import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api, resetCsrf } from '../lib/api';
import { useMe } from '../lib/auth';
import { notify } from '../lib/notify';
import { MENU, type MenuGroup } from '../menu';
import logoWhite from '../assets/logo-white.png';

/** Grup aktif jika URL diawali salah satu URL anaknya (termasuk pola lama /common/brandEdit/1). */
function isGroupActive(group: MenuGroup, pathname: string) {
  return (group.children ?? []).some((c) => pathname.startsWith(c.to));
}

export function AppLayout() {
  const { data: user } = useMe();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  async function logout() {
    try {
      await api.post('/api/auth/logout');
    } catch (err) {
      notify.error(err);
    } finally {
      resetCsrf();
      queryClient.clear();
      navigate('/', { replace: true });
    }
  }

  return (
    <div className="app-shell">
      <aside className={`app-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Menu utama">
        <Link to="/home" className="app-brand" onClick={() => setSidebarOpen(false)}>
          <img src={logoWhite} alt="Pattallassang Variasi" width={168} height={41} />
        </Link>
        <nav>
          <ul className="list-unstyled m-0 app-nav">
            {MENU.map((group) => {
              if (group.to) {
                return (
                  <li key={group.label}>
                    <NavLink to={group.to} className="app-nav-link" onClick={() => setSidebarOpen(false)}>
                      <i className={`fa-solid ${group.icon} fa-fw`} aria-hidden /> {group.label}
                    </NavLink>
                  </li>
                );
              }
              const active = isGroupActive(group, pathname);
              const open = openGroups[group.label] ?? active;
              return (
                <li key={group.label}>
                  <button
                    type="button"
                    className={`app-nav-link app-nav-group ${active ? 'active-group' : ''}`}
                    aria-expanded={open}
                    onClick={() => setOpenGroups((s) => ({ ...s, [group.label]: !open }))}
                  >
                    <i className={`fa-solid ${group.icon} fa-fw`} aria-hidden /> {group.label}
                    <i
                      className={`fa-solid fa-chevron-${open ? 'down' : 'right'} ms-auto small`}
                      aria-hidden
                    />
                  </button>
                  {open && (
                    <ul className="list-unstyled app-subnav">
                      {group.children?.map((child) => (
                        <li key={child.to}>
                          <NavLink
                            to={child.to}
                            end
                            className="app-nav-link"
                            onClick={() => setSidebarOpen(false)}
                          >
                            {child.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      {sidebarOpen && <div className="app-backdrop" onClick={() => setSidebarOpen(false)} />}

      <div className="app-main">
        <header className="app-header">
          <button
            type="button"
            className="btn btn-link text-body d-lg-none p-0 me-2"
            aria-label="Buka menu"
            onClick={() => setSidebarOpen(true)}
          >
            <i className="fa-solid fa-bars fa-lg" aria-hidden />
          </button>
          <div className="ms-auto d-flex align-items-center gap-3">
            <span className="text-truncate">
              <i className="fa-regular fa-circle-user me-1" aria-hidden />
              {user?.name}
            </span>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={logout}>
              <i className="fa-solid fa-right-from-bracket me-1" aria-hidden />
              Logout
            </button>
          </div>
        </header>
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
