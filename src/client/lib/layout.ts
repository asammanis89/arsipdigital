import '../styles/app.css';
import { Offcanvas } from 'bootstrap';
import type { Role } from '../../shared/constants';
import { ROLE_LABELS } from '../../shared/constants';
import { api } from './api';
import { $, confirmDialog, html, initials, raw, setHtml, showError, toast } from './dom';
import { startMotion } from './motion';
import { startOverflowMenus } from './overflow';
import { initTheme, themeToggleButton } from './theme';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  unit_id: number | null;
  unit_name: string | null;
}

interface NavItem {
  key: string;
  label: string;
  short: string;
  icon: string;
  href: string;
  roles: Role[];
  sepBefore?: boolean;
}

export const ALL_ROLES: Role[] = ['admin', 'arsiparis', 'staf'];
export const MANAGERS: Role[] = ['admin', 'arsiparis'];

const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dasbor', short: 'Dasbor', icon: 'grid-1x2', href: '/app/dashboard.html', roles: ALL_ROLES },
  { key: 'archives', label: 'Arsip', short: 'Arsip', icon: 'archive', href: '/app/archives.html', roles: ALL_ROLES },
  { key: 'loans', label: 'Peminjaman', short: 'Pinjam', icon: 'journal-arrow-up', href: '/app/loans.html', roles: ALL_ROLES },
  { key: 'reports', label: 'Laporan', short: 'Laporan', icon: 'bar-chart-line', href: '/app/reports.html', roles: MANAGERS },
  { key: 'classifications', label: 'Klasifikasi', short: 'Klasifikasi', icon: 'diagram-3', href: '/app/classifications.html', roles: MANAGERS, sepBefore: true },
  { key: 'units', label: 'Unit kerja', short: 'Unit', icon: 'building', href: '/app/units.html', roles: ['admin'] },
  { key: 'users', label: 'Akun pengguna', short: 'Akun', icon: 'people', href: '/app/users.html', roles: ['admin'] },
  { key: 'activity', label: 'Log aktivitas', short: 'Log', icon: 'clock-history', href: '/app/activity.html', roles: ['admin'] },
  { key: 'site', label: 'Tampilan situs', short: 'Tampilan', icon: 'image', href: '/app/site.html', roles: ['admin'] },
  { key: 'account', label: 'Kata sandi', short: 'Sandi', icon: 'shield-lock', href: '/app/account.html', roles: ALL_ROLES, sepBefore: true },
];

export const DEMO_NOTICE = 'Demo portofolio independen — bukan sistem resmi pemerintah. Seluruh data bersifat sintetis.';

function navLinks(items: NavItem[], activeKey: string, short: boolean) {
  return html`${items.map(
    (i, index) => html`${i.sepBefore && index > 0 ? html`<div class="rail-sep" role="separator"></div>` : raw('')}<a href="${i.href}" class="${i.key === activeKey ? 'active' : ''}" ${i.key === activeKey ? raw('aria-current="page"') : ''} title="${short ? i.label : ''}"><i class="bi bi-${i.icon}" aria-hidden="true"></i><span>${short ? i.short : i.label}</span></a>`,
  )}`;
}

/**
 * Renders the signed-in shell (demo banner, icon rail, top bar with archive search) and returns the user.
 * Pages pass the roles allowed to view them; others are sent to the dashboard (the API enforces this too).
 */
export async function mountApp(activeKey: string, allowed: Role[] = ALL_ROLES): Promise<{ user: CurrentUser; content: HTMLElement }> {
  let user: CurrentUser;
  try {
    user = (await api<{ user: CurrentUser }>('/auth/me')).user;
  } catch (error) {
    showError(error);
    throw error;
  }
  if (!allowed.includes(user.role)) {
    location.replace('/app/dashboard.html');
    throw new Error('forbidden');
  }

  const pageContent = $('#page')!;
  pageContent.remove();
  // Keep page-level siblings such as modal dialogs; they are re-attached after the shell is rendered.
  const keep = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT');
  const items = NAV.filter((item) => item.roles.includes(user.role));
  const main = items.filter((i) => i.key !== 'account');
  const account = items.filter((i) => i.key === 'account');
  const section = NAV.find((i) => i.key === activeKey)?.label ?? '';
  const q = activeKey === 'archives' ? (new URLSearchParams(location.search).get('q') ?? '') : '';
  const roleText = `${ROLE_LABELS[user.role]}${user.role === 'staf' && user.unit_name ? ` · ${user.unit_name}` : ''}`;

  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" style="z-index:1100" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>${DEMO_NOTICE}</div>
    <div class="shell">
      <nav class="rail" aria-label="Menu utama">
        <a class="rail-brand" href="/app/dashboard.html" aria-label="ArsipDigital — dasbor"><img src="/favicon.svg" alt="" width="44" height="44" /></a>
        <div class="rail-nav">${navLinks(main, activeKey, true)}</div>
        <div class="rail-nav rail-bottom">${navLinks(account, activeKey, true)}</div>
      </nav>
      <div class="shell-main">
        <header class="topbar">
          <button type="button" class="btn btn-light btn-icon menu-btn" id="menu-btn" aria-controls="nav-drawer" aria-expanded="false" aria-label="Buka menu"><i class="bi bi-list fs-5" aria-hidden="true"></i></button>
          <div class="topbar-title"><span class="app-name">ArsipDigital</span><span class="section">${section} · Kabupaten Contoh (fiktif)</span></div>
          <form class="topbar-search" action="/app/archives.html" method="get" role="search">
            <i class="bi bi-search" aria-hidden="true"></i>
            <label class="visually-hidden" for="global-q">Cari arsip</label>
            <input class="form-control" id="global-q" name="q" type="search" placeholder="Cari kode, judul, atau lokasi arsip…" maxlength="100" value="${q}" autocomplete="off" />
          </form>
          <div class="topbar-user">
            ${themeToggleButton()}
            <span class="who"><b>${user.name}</b><span>${roleText}</span></span>
            <span class="avatar" aria-hidden="true">${initials(user.name)}</span>
            <button type="button" class="btn btn-light btn-sm" id="logout"><i class="bi bi-box-arrow-right me-1" aria-hidden="true"></i>Keluar</button>
          </div>
        </header>
        <main class="workspace-main" id="main" tabindex="-1"></main>
      </div>
    </div>
    <div class="offcanvas offcanvas-start drawer" tabindex="-1" id="nav-drawer" aria-labelledby="nav-drawer-title">
      <div class="offcanvas-header border-bottom">
        <div class="d-flex align-items-center gap-2"><img src="/favicon.svg" alt="" width="32" height="32" /><h2 class="offcanvas-title h5 mb-0" id="nav-drawer-title">ArsipDigital</h2></div>
        <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Tutup menu"></button>
      </div>
      <div class="offcanvas-body">
        <div class="small text-muted mb-3">${user.name} · ${roleText}</div>
        <nav class="drawer-nav" aria-label="Menu utama (ponsel)">${navLinks(items, activeKey, false)}</nav>
      </div>
    </div>`,
  );
  $('#main')!.append(pageContent);
  pageContent.hidden = false;
  document.body.append(...keep);
  initTheme();
  startMotion();
  startOverflowMenus();

  const drawerEl = $('#nav-drawer')!;
  const drawer = new Offcanvas(drawerEl);
  const menuBtn = $('#menu-btn')!;
  menuBtn.addEventListener('click', () => drawer.show());
  drawerEl.addEventListener('shown.bs.offcanvas', () => menuBtn.setAttribute('aria-expanded', 'true'));
  drawerEl.addEventListener('hidden.bs.offcanvas', () => menuBtn.setAttribute('aria-expanded', 'false'));
  matchMedia('(min-width: 992px)').addEventListener('change', (e) => e.matches && drawer.hide());

  $('#logout')!.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Keluar', message: 'Akhiri sesi Anda sekarang?', confirmText: 'Keluar', danger: false }))) return;
    try {
      await api('/auth/logout', { method: 'POST' });
      location.href = '/?logout=1';
    } catch (error) {
      showError(error);
    }
  });

  const flash = sessionStorage.getItem('flash');
  if (flash) {
    sessionStorage.removeItem('flash');
    toast(flash);
  }
  return { user, content: pageContent };
}

/** Show a success toast on the next page (used after redirects). */
export function flashNext(message: string) {
  try {
    sessionStorage.setItem('flash', message);
  } catch {
    /* storage blocked: the next page simply shows no toast */
  }
}

/** Reads the page id from `?id=`; null when missing or not a positive integer. */
export function pageId(): number | null {
  const id = Number(new URLSearchParams(location.search).get('id'));
  return Number.isInteger(id) && id > 0 ? id : null;
}
