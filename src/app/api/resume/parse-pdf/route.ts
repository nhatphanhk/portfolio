import { isSameOrigin } from '@/lib/request-origin';
import { downloadPublicFile } from '@/lib/external-download';
import { prisma } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { ensureAdmin } from '@/lib/auth-utils';
import { parseResumePdfText } from '@/lib/pdf-resume-parser';
import { checkRateLimit, getClientIp, RATE_LIMIT_PRESETS, isSafePublicUrl } from '@/lib/rate-limit';
import { put } from '@vercel/blob';
import path from 'path';
import fs from 'fs/promises';

// Polyfill DOMMatrix and canvas primitives for pdfjs in Node.js runtime
if (typeof (global as any).DOMMatrix === 'undefined') {
  (global as any).DOMMatrix = class DOMMatrix {
    a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
    m11 = 1; m12 = 0; m13 = 0; m14 = 0;
    m21 = 0; m22 = 1; m23 = 0; m24 = 0;
    m31 = 0; m32 = 0; m33 = 1; m34 = 0;
    m41 = 0; m42 = 0; m43 = 0; m44 = 1;
    is2D = true;
    isIdentity = true;
    constructor() {}
  };
}
if (typeof (global as any).ImageData === 'undefined') {
  (global as any).ImageData = class ImageData {
    width = 0; height = 0; data = new Uint8ClampedArray(0);
    constructor(w = 0, h = 0) { this.width = w; this.height = h; }
  };
}
if (typeof (global as any).Path2D === 'undefined') {
  (global as any).Path2D = class Path2D {
    constructor() {}
  };
}

// pdf-parse dynamic import to avoid any build-time packaging conflicts
export const maxDuration = 90;

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 });
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`parse-pdf:${ip}`, RATE_LIMIT_PRESETS.AI_PARSING.limit, RATE_LIMIT_PRESETS.AI_PARSING.windowMs)) {
      return NextResponse.json(
        { error: 'Quá nhiều yêu cầu xử lý CV. Vui lòng thử lại sau.' },
        { status: 429 }
      );
    }

    let uploaderEmail: string;
    try {
      uploaderEmail = (await ensureAdmin()).email;
    } catch {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const url = formData.get('url') as string | null;

    let buffer: Buffer;
    let fileName = 'resume.pdf';
    let fileSize = 0;
    let fileUrl: string | undefined;

    if (file instanceof File) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        return NextResponse.json(
          { error: 'Tệp tải lên phải có định dạng PDF (.pdf)' },
          { status: 400 }
        );
      }

      if (file.size > 15 * 1024 * 1024) {
        return NextResponse.json(
          { error: 'Kích thước tệp vượt quá giới hạn 15MB' },
          { status: 400 }
        );
      }

      fileName = file.name.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9._-]/g, '_') + '.pdf';
      fileSize = file.size;
      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
      if (buffer.subarray(0, 5).toString() !== '%PDF-') {
        return NextResponse.json({ error: 'Invalid PDF file' }, { status: 400 });
      }

    } else if (url) {
      const trimmedUrl = url.trim();
      fileUrl = trimmedUrl;
      if (trimmedUrl.startsWith('/uploads/')) {
        // Resolve inside public/uploads only (no ../ escapes)
        const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
        const filePath = path.resolve(uploadsDir, path.basename(trimmedUrl));
        if (!filePath.startsWith(uploadsDir + path.sep)) {
          return NextResponse.json({ error: 'Đường dẫn file không hợp lệ' }, { status: 400 });
        }
        buffer = await fs.readFile(filePath);
        fileName = path.basename(filePath);
        fileSize = buffer.length;
      } else if (trimmedUrl.startsWith('http')) {
        if (!isSafePublicUrl(trimmedUrl)) {
          return NextResponse.json({ error: 'Đường dẫn URL không an toàn hoặc thuộc mạng nội bộ' }, { status: 400 });
        }
        try {
          ({ buffer } = await downloadPublicFile(trimmedUrl, 15 * 1024 * 1024, 20_000));
        } catch {
          return NextResponse.json({ error: 'Unable to download PDF' }, { status: 400 });
        }
        if (buffer.length > 15 * 1024 * 1024 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
          return NextResponse.json({ error: 'URL không trỏ tới một file PDF hợp lệ (tối đa 15MB)' }, { status: 400 });
        }
        fileName = trimmedUrl.split('/').pop() || 'resume.pdf';
        fileSize = buffer.length;
      } else {
        return NextResponse.json({ error: 'Đường dẫn URL không hợp lệ' }, { status: 400 });
      }
    } else {
      return NextResponse.json({ error: 'Vui lòng cung cấp file hoặc URL của file PDF' }, { status: 400 });
    }

    if (buffer.length > 15 * 1024 * 1024 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return NextResponse.json({ error: 'Invalid PDF file' }, { status: 400 });
    }

    const useAi = formData.get('useAi') === 'true' || formData.get('useAi') === '1';
    const apiKey = (formData.get('apiKey') as string | null) || undefined;

    // Parse PDF text using pdf-parse
    const pdfParse = require('pdf-parse/lib/pdf-parse');
    const parsedPdf = await pdfParse(buffer);
    const rawText = parsedPdf.text || '';

    if (!rawText.trim()) {
      return NextResponse.json(
        {
          error:
            'Không thể đọc nội dung văn bản từ file PDF (có thể là file scan/ảnh). Vui lòng sử dụng file PDF chứa văn bản có thể chọn được.',
        },
        { status: 422 }
      );
    }

    // Extract structured CV data: Try Gemini AI if enabled or key available, fallback to regex
    let parsedData;
    let aiEnhanced = false;
    let aiError: string | undefined;

    const hasGeminiKey = Boolean(apiKey || process.env.GEMINI_API_KEY);
    if (useAi && hasGeminiKey) {
      try {
        const { parseResumeWithGemini } = await import('@/lib/gemini-resume-parser');
        parsedData = await parseResumeWithGemini(rawText, apiKey);
        aiEnhanced = true;
      } catch (err: any) {
        console.warn('Gemini parsing failed, falling back to rule-based parser:', err);
        aiError = err.message;
        parsedData = parseResumePdfText(rawText);
      }
    } else {
      parsedData = parseResumePdfText(rawText);
    }

    if (file instanceof File) {
      // Save file for persistence / resumeUrl attachment
      try {
        if (process.env.BLOB_READ_WRITE_TOKEN) {
          const blob = await put(`document/${Date.now()}-${fileName}`, buffer, {
            access: 'public',
            contentType: 'application/pdf',
            addRandomSuffix: true,
          });
          fileUrl = blob.url;
        } else {
          const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
          await fs.mkdir(uploadsDir, { recursive: true });
          const safeName = `${Date.now()}-${fileName}`;
          const filePath = path.join(uploadsDir, safeName);
          await fs.writeFile(filePath, buffer);
          fileUrl = `/uploads/${safeName}`;
        }
        const owner = await prisma.user.upsert({
          where: { email: uploaderEmail },
          update: {},
          create: { email: uploaderEmail, name: 'Administrator', password: '', role: 'ADMIN' },
          select: { id: true },
        });
        await prisma.media.create({ data: {
          url: fileUrl, filename: fileName, size: fileSize, mimetype: 'application/pdf', fileType: 'document',
          uploadedById: owner.id,
        } });
      } catch (saveError) {
        console.warn('Could not persist file to uploads directory, continuing with parsed data', saveError);
      }
    }

    return NextResponse.json({
      ok: true,
      data: parsedData,
      aiEnhanced,
      aiError,
      fileUrl,
      fileName,
      fileSize,
      pages: parsedPdf.numpages || 1,
    });
  } catch (error: any) {
    console.error('Error parsing PDF resume:', error);
    return NextResponse.json(
      {
        error: error.message || 'Có lỗi xảy ra khi phân tích tệp PDF CV.',
      },
      { status: 500 }
    );
  }
}
