'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ADMIN_NAVIGATION_EVENT } from '@/hooks/use-unsaved-changes-guard';

export function AdminCommandPalette({ links, posts }: {
  links: { title: string; url: string }[];
  posts: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || event.repeat) return;
      event.preventDefault();
      setOpen(current => !current);
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, []);

  const navigate = (url: string) => {
    setOpen(false);
    const event = new CustomEvent(ADMIN_NAVIGATION_EVENT, { detail: url, cancelable: true });
    if (window.dispatchEvent(event)) router.push(url);
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Điều hướng quản trị">
      <CommandInput placeholder="Tìm trang hoặc bài viết…" />
      <CommandList>
        <CommandEmpty>Không tìm thấy kết quả.</CommandEmpty>
        <CommandGroup heading="Trang quản trị">
          {links.map(link => <CommandItem key={link.url} value={link.title + ' ' + link.url}
            onSelect={() => navigate(link.url)}>{link.title}</CommandItem>)}
          <CommandItem onSelect={() => navigate('/nhatphanhk102/blogs/editor/new')}>Tạo bài viết</CommandItem>
          <CommandItem onSelect={() => navigate('/nhatphanhk102/projects?create=1')}>Tạo dự án</CommandItem>
        </CommandGroup>
        <CommandGroup heading="Sửa bài viết">
          {posts.map(post => <CommandItem key={post.id} value={post.title + ' ' + post.id}
            onSelect={() => navigate('/nhatphanhk102/blogs/editor/' + post.id)}>{post.title}</CommandItem>)}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
