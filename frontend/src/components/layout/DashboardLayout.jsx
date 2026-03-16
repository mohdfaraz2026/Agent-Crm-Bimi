import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

const DashboardLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarPinned, setIsSidebarPinned] = useState(() => {
    return localStorage.getItem('sidebarPinned') === 'true';
  });

  const handlePinToggle = (pinned) => {
    setIsSidebarPinned(pinned);
    localStorage.setItem('sidebarPinned', pinned);
  };

  return (
    <div className="h-screen overflow-x-hidden overflow-y-auto" style={{ backgroundColor: 'var(--color-body-bg)' }}>
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isSidebarPinned={isSidebarPinned}
        onPinToggle={handlePinToggle}
      />
      <Navbar 
        onMenuClick={() => setSidebarOpen(!sidebarOpen)} 
        isSidebarPinned={isSidebarPinned}
      />

      <main className={`pt-16 min-h-screen transition-all duration-300 ${isSidebarPinned ? 'md:ml-72' : 'md:ml-20'}`}>
        <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;
