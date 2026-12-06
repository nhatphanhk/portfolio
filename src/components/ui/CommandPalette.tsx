'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Home, User, Mail, FileText, Briefcase, Layers, Cpu, Award, Route } from 'lucide-react';
import { getPublicSearchCatalog } from '@/lib/actions/search';
import { PROFILE } from '@/data/content';
import { toast } from 'sonner';
import { useLanguage } from '@/lib/i18n/context';

export const OPEN_PUBLIC_SEARCH = 'portfolio:open-search';

export function CommandPalette() {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { t, locale, toggleLocale } = useLanguage();
  const [catalog, setCatalog] = React.useState<Awaited<ReturnType<typeof getPublicSearchCatalog>> | null>(null);
  const [catalogError, setCatalogError] = React.useState(false);

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(open => !open);
      }
    };
    const show = () => setOpen(true);
    document.addEventListener('keydown', down);
    window.addEventListener(OPEN_PUBLIC_SEARCH, show);
    return () => {
      document.removeEventListener('keydown', down);
      window.removeEventListener(OPEN_PUBLIC_SEARCH, show);
    };
  }, []);

  React.useEffect(() => {
    if (!open || catalog) return;
    let cancelled = false;
    getPublicSearchCatalog().then(items => {
      if (!cancelled) setCatalog(items);
    }).catch(() => {
      if (!cancelled) setCatalogError(true);
    });
    return () => { cancelled = true; };
  }, [open, catalog]);

  const runCommand = React.useCallback((command: () => unknown) => {
    setOpen(false);
    command();
  }, []);

  const items = [
    { href: '/', label: t('nav.home'), icon: Home },
    { href: '/blog', label: t('nav.blogs'), icon: FileText },
    { href: '/blog/series', label: t('nav.series'), icon: Layers },
    { href: '/project', label: t('nav.projects'), icon: Briefcase },
    { href: '/skills', label: t('nav.skills'), icon: Cpu },
    { href: '/journey', label: t('nav.journey'), icon: Route },
    { href: '/certifications', label: t('nav.certifications'), icon: Award },
    { href: '/resume', label: t('nav.resume'), icon: User },
    { href: '/contact', label: t('nav.contact'), icon: Mail },
  ];

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title={t('commandPalette.title')}>
      <CommandInput placeholder={t('commandPalette.placeholder')} />
      <CommandList>
        <CommandEmpty>{t('commandPalette.empty')}</CommandEmpty>

        <CommandGroup heading={t('commandPalette.navigation')}>
          {items.map(({ href, label, icon: Icon }) => (
            <CommandItem key={href} value={`${label} ${href}`} onSelect={() => runCommand(() => router.push(href))}>
              <Icon className="mr-2 h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading={locale === 'vi' ? 'Nội dung' : 'Content'}>
          {catalog?.map(item => <CommandItem key={item.href} value={item.title + ' ' + item.href}
            onSelect={() => runCommand(() => router.push(item.href))}>{item.title}</CommandItem>)}
          {catalogError && !catalog && <p className="p-2 text-xs text-muted-foreground">
            {locale === 'vi' ? 'Không thể tải danh mục.' : 'Could not load the catalog.'}
          </p>}
        </CommandGroup>
        <CommandGroup heading={locale === 'vi' ? 'Thao tác nhanh' : 'Quick actions'}>
          <CommandItem onSelect={() => runCommand(toggleLocale)}>{locale === 'vi' ? 'Chuyển sang tiếng Anh' : 'Switch to Vietnamese'}</CommandItem>
          {PROFILE.resumeUrl && <CommandItem onSelect={() => runCommand(() => window.open(PROFILE.resumeUrl, '_blank', 'noopener,noreferrer'))}>
            {locale === 'vi' ? 'Tải CV' : 'Download resume'}</CommandItem>}
          <CommandItem onSelect={() => runCommand(() => navigator.clipboard.writeText(PROFILE.email)
            .then(() => toast.success(locale === 'vi' ? 'Đã sao chép email' : 'Email copied'))
            .catch(() => toast.error(locale === 'vi' ? 'Không thể sao chép email' : 'Could not copy email')))}>
            {locale === 'vi' ? 'Sao chép email' : 'Copy email'}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
