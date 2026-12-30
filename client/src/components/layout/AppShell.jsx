import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Outlet } from 'react-router-dom';
import {
  closeMobileSidebar,
  selectMobileSidebarOpen,
  toggleMobileSidebar,
} from '../../store/appSlice.js';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';

export default function AppShell({ children = null }) {
  const dispatch = useDispatch();
  const mobileOpen = useSelector(selectMobileSidebarOpen);

  const handleToggleMobile = useCallback(() => {
    dispatch(toggleMobileSidebar());
  }, [dispatch]);

  const handleCloseMobile = useCallback(() => {
    dispatch(closeMobileSidebar());
  }, [dispatch]);

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body flex">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={handleCloseMobile} />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          onOpenMobileSidebar={handleToggleMobile}
          mobileSidebarOpen={mobileOpen}
        />

        <main className="flex-1 p-4 sm:p-6 flex flex-col gap-6 min-w-0">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}
