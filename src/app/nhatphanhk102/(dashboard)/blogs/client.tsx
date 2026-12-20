'use client';

import { useState, useMemo, useEffect, useTransition } from 'react';
import { FileText, Plus, Pencil, Trash2, Search, Filter, Layers, ChevronDown, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { DeleteDialog } from '@/components/admin/DeleteDialog';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { AdminPageHeader, ADMIN_PAGE_CLASS } from '@/components/admin/AdminPageHeader';
import { PaginationControl } from '@/components/ui/PaginationControl';
import { deleteBlog, publishSelectedBlogs } from '@/lib/actions/blog';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatDate } from '@/lib/utils';

type Blog = {
  id: string;
  title: string;
  slug: string;
  status: string;
  viewCount?: number;
  publishedAt: Date | null;
  excerpt: string | null;
  content: string;
  thumbnailUrl: string | null;
  tags: { tag: { name: string } }[];
  series?: { id: string; title: string; slug: string } | null;
};

const ITEMS_PER_PAGE = 10;

interface AdminBlogsClientProps {
  blogs: Blog[];
}

export function AdminBlogsClient({ blogs }: AdminBlogsClientProps) {
  const router = useRouter();
  const [deleteTarget, setDeleteTarget] = useState<Blog | null>(null);

  const [search, setSearch] = useState('');
  const [seriesFilter, setSeriesFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Extract all unique tags
  const allTags = useMemo(() => {
    const set = new Set<string>();
    blogs.forEach(b => b.tags.forEach(t => set.add(t.tag.name)));
    return Array.from(set).sort();
  }, [blogs]);

  // Extract all unique series
  const allSeries = useMemo(() => {
    const map = new Map<string, string>();
    blogs.forEach(b => {
      if (b.series) {
        map.set(b.series.id, b.series.title);
      }
    });
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [blogs]);

  const filtered = useMemo(() => {
    return blogs.filter(blog => {
      if (statusFilter !== 'ALL' && blog.status !== statusFilter) return false;
      if (tagFilter !== 'ALL' && !blog.tags.some(t => t.tag.name === tagFilter)) return false;
      if (seriesFilter !== 'ALL') {
        if (seriesFilter === 'NONE') {
          if (blog.series) return false;
        } else {
          if (blog.series?.id !== seriesFilter) return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchTitle = blog.title.toLowerCase().includes(q);
        const matchSlug = blog.slug.toLowerCase().includes(q);
        const matchExcerpt = (blog.excerpt ?? '').toLowerCase().includes(q);
        const matchTag = blog.tags.some(t => t.tag.name.toLowerCase().includes(q));
        const matchSeries = blog.series?.title.toLowerCase().includes(q) ?? false;
        if (!matchTitle && !matchSlug && !matchExcerpt && !matchTag && !matchSeries) return false;
      }
      return true;
    });
  }, [blogs, statusFilter, tagFilter, seriesFilter, search]);

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  // Keep the page in range when rows are deleted or filters shrink the list
  useEffect(() => {
    setCurrentPage(p => Math.min(p, totalPages));
  }, [totalPages]);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useState<string[]>([]);
  const selectRow = (id: string) => setSelected(previous => previous.includes(id)
    ? previous.filter(item => item !== id) : [...previous, id]);
  const allOnPage = paginated.length > 0 && paginated.every(row => selected.includes(row.id));
  const selectPage = () => setSelected(previous => {
    const pageIds = paginated.map(row => row.id);
    return allOnPage ? previous.filter(id => !pageIds.includes(id)) : [...new Set([...previous, ...pageIds])];
  });

  const publish = () => startTransition(async () => {
    try {
      const result = await publishSelectedBlogs(selected);
      if (!result.ok) throw new Error();
      toast.success('Đã xuất bản các bài đã chọn.');
      setSelected([]);
      router.refresh();
    } catch { toast.error('Không thể xuất bản các bài đã chọn.'); }
  });

  return (
    <main className={ADMIN_PAGE_CLASS}>
      <AdminPageHeader
        title="Bài viết"
        description={`${blogs.length} bài viết`}
        actions={
          <Link
            id="create-blog-btn"
            href="/nhatphanhk102/blogs/editor/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-foreground text-background rounded-lg text-sm font-medium hover:bg-foreground/90 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Viết bài mới
          </Link>
        }
      />

      {selected.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm" aria-live="polite">
        <span>{selected.length} mục đã chọn</span>
        <button type="button" className="rounded-md border px-3 py-1.5" onClick={publish} disabled={isPending}>Xuất bản</button>
        <button type="button" className="text-muted-foreground hover:underline" onClick={() => setSelected([])}>Bỏ chọn</button>
      </div>}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        {/* Search input */}
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Tìm theo tiêu đề, tóm tắt, thẻ…"
            aria-label="Tìm bài viết"
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-xl border border-border bg-card shadow-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors"
          />
        </div>

        {/* Series filter select dropdown */}
        <div className="relative w-full sm:w-56">
          <Layers className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <select
            value={seriesFilter}
            aria-label="Lọc theo series"
            onChange={e => {
              setSeriesFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-8 pr-7 py-2 text-xs rounded-xl border border-border bg-card shadow-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 appearance-none cursor-pointer truncate transition-colors"
          >
            <option value="ALL">Tất cả series ({allSeries.length})</option>
            <option value="NONE">Không thuộc series</option>
            {allSeries.map(s => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Status filter */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card shadow-xs text-xs text-muted-foreground transition-colors">
            <Filter className="h-3.5 w-3.5" />
            <span className="font-medium">Trạng thái:</span>
            <select
              value={statusFilter}
              aria-label="Lọc theo trạng thái"
              onChange={e => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-transparent text-foreground outline-none font-medium cursor-pointer"
            >
              <option value="ALL">Tất cả</option>
              <option value="PUBLISHED">Đã xuất bản</option>
              <option value="DRAFT">Bản nháp</option>
              <option value="ARCHIVED">Lưu trữ</option>
            </select>
          </div>

          {/* Tag filter */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card shadow-xs text-xs text-muted-foreground transition-colors">
              <span className="font-medium">Thẻ:</span>
              <select
                value={tagFilter}
                aria-label="Lọc theo thẻ"
                onChange={e => {
                  setTagFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-foreground outline-none font-medium cursor-pointer max-w-[120px] truncate"
              >
                <option value="ALL">Tất cả thẻ</option>
                {allTags.map(tag => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Table Card Container */}
      <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        {paginated.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground bg-card">
            <FileText className="h-10 w-10 mb-3 opacity-30" />
            <p className="font-medium text-foreground">Không có bài viết nào</p>
            <p className="text-xs text-muted-foreground mt-1">
              {search || seriesFilter !== 'ALL' || statusFilter !== 'ALL' || tagFilter !== 'ALL'
                ? 'Thử đổi từ khóa hoặc bộ lọc'
                : 'Nhấn "Viết bài mới" để tạo bài đầu tiên'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 border-b border-border text-foreground/80 font-semibold text-xs uppercase tracking-wider">
                <tr>
                  <th className="pl-4"><input type="checkbox" checked={allOnPage} onChange={selectPage} aria-label="Chọn các mục trên trang" /></th>
                  <th className="text-left px-4 py-3.5 font-semibold">Tiêu đề & series</th>
                  <th className="text-left px-4 py-3.5 font-semibold hidden md:table-cell">Thẻ</th>
                  <th className="text-left px-4 py-3.5 font-semibold hidden sm:table-cell">Ngày xuất bản</th>
                  <th className="text-left px-4 py-3.5 font-semibold hidden lg:table-cell">Lượt xem</th>
                  <th className="text-left px-4 py-3.5 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3.5 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {paginated.map(blog => (
                  <tr
                    key={blog.id}
                    onClick={() => router.push(`/nhatphanhk102/blogs/editor/${blog.id}`)}
                    className="hover:bg-primary/5 cursor-pointer transition-colors group"
                  >
                    <td className="pl-4" onClick={event => event.stopPropagation()}>
                      <input type="checkbox" aria-label={'Chọn ' + blog.title} checked={selected.includes(blog.id)} onChange={() => selectRow(blog.id)} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-primary shrink-0" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-foreground group-hover:text-primary transition-colors line-clamp-1">
                              {blog.title}
                            </span>
                            {blog.series && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                                <Layers className="w-2.5 h-2.5" />
                                {blog.series.title}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-muted-foreground block mt-0.5">
                            /{blog.slug}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {blog.tags.slice(0, 3).map(t => (
                          <span
                            key={t.tag.name}
                            className="px-2 py-0.5 text-xs bg-muted rounded-md font-medium text-muted-foreground border border-border/50"
                          >
                            {t.tag.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground hidden sm:table-cell">
                      {blog.publishedAt
                        ? formatDate(blog.publishedAt, 'vi')
                        : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground hidden lg:table-cell">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-md bg-muted text-foreground">
                        <Eye className="w-3.5 h-3.5 text-primary" />
                        {(blog.viewCount ?? 0).toLocaleString('vi-VN')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={blog.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center gap-1 justify-end">
                        {/* Edit → redirect to full-page editor */}
                        <Link
                          href={`/nhatphanhk102/blogs/editor/${blog.id}`}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Sửa ${blog.title}`}
                          className="p-1.5 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-muted"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Xóa ${blog.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(blog);
                          }}
                          className="p-1.5 text-muted-foreground hover:text-destructive transition-colors rounded-lg hover:bg-destructive/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > 0 && (
          <div className="p-4 bg-card border-t border-border">
            <PaginationControl
              locale="vi"
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filtered.length}
              pageSize={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* Delete Dialog */}
      {deleteTarget && (
        <DeleteDialog
          open={!!deleteTarget}
          onOpenChange={open => !open && setDeleteTarget(null)}
          title={`Xóa "${deleteTarget.title}"?`}
          description="Bài viết cùng các bản dịch và lượt xem sẽ bị xóa vĩnh viễn."
          successMessage="Đã xóa bài viết."
          onConfirm={() => deleteBlog(deleteTarget.id)}
        />
      )}
    </main>
  );
}
