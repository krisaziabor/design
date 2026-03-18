'use client';
import React from 'react';
import AlternateSidebar from '../components/AlternateSidebar';
import CustomSignIn from '../components/CustomSignIn';
import MobileDrawerMenu from '../components/MobileDrawerMenu';

function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false);
  React.useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  return isMobile;
}

export default function SignInPage() {
  const isMobile = useIsMobile();
  const [hasMounted, setHasMounted] = React.useState(false);
  React.useEffect(() => {
    setHasMounted(true);
  }, []);
  return (
    <>
      <div className="min-h-screen flex flex-row bg-off-white dark:bg-off-black">
        {!isMobile && (
          <div className="sticky top-0 h-screen z-10">
            <AlternateSidebar />
          </div>
        )}
        <main className="flex-1 flex flex-col items-start px-4 py-8 overflow-y-auto max-h-screen text-black dark:text-white">
          <div className="w-full max-w-xl text-sm text-black font-normal font-[family-name:var(--font-albragrotesk)]">
            <CustomSignIn />
          </div>
        </main>
      </div>
      {hasMounted && isMobile && (
        <MobileDrawerMenu selected={{ type: 'all' }} onSelect={() => {}} />
      )}
    </>
  );
} 