import React, { useState, useCallback } from 'react';
import { useAuth } from './context/AuthContext';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import Directory from './components/Directory';
import MustRead from './components/MustRead';
import DirectChat from './components/DirectChat';
import GroupChat from './components/GroupChat';
import Relax from './components/Relax';
import AdminPanel from './components/AdminPanel';
import LoginModal from './components/LoginModal';

export default function App() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState('directory');
  const [targetUserId, setTargetUserId] = useState(null);
  const [targetGroupId, setTargetGroupId] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleSelectTab = useCallback((tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  }, []);

  const handleStartDirectChat = useCallback((userId) => {
    setTargetUserId(userId);
    setActiveTab('messages');
    setMobileNavOpen(false);
  }, []);

  const handleHeaderNavigate = useCallback((tab, referenceId) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    if (tab === 'messages' && referenceId) {
      setTargetUserId(referenceId);
    } else if (tab === 'groups' && referenceId) {
      setTargetGroupId(referenceId);
    }
  }, []);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="h-[100dvh] w-full flex flex-col items-center justify-center bg-surface-rail text-white px-4"
      >
        <div
          aria-hidden="true"
          className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin motion-reduce:animate-none mb-3"
        />
        <p className="text-sm font-medium text-slate-300">Loading FTU Chat Workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginModal />;
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-surface-canvas text-ink-primary overflow-hidden">
      <Header
        onNavigate={handleHeaderNavigate}
        mobileNavOpen={mobileNavOpen}
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
          {activeTab === 'directory' && (
            <Directory onStartChat={handleStartDirectChat} />
          )}

          {activeTab === 'mustread' && <MustRead />}

          {activeTab === 'messages' && (
            <DirectChat
              targetUserId={targetUserId}
              onSelectUser={setTargetUserId}
            />
          )}

          {activeTab === 'groups' && (
            <GroupChat
              targetGroupId={targetGroupId}
              onSelectGroup={setTargetGroupId}
            />
          )}

          {activeTab === 'relax' && <Relax />}

          {activeTab === 'admin' && user.role === 'Admin' && <AdminPanel />}
        </main>
      </div>
    </div>
  );
}
