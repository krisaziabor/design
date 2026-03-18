'use client';

import React, { useState, useEffect } from 'react';
import { useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

interface ConnectedProjectsEditorProps {
  element: { _id: string; connectedProjects?: Array<{ _id?: string; _ref?: string; name?: string; title?: string }> } | null;
  onUpdated?: () => void;
  /** When true, only show the trigger + modal (e.g. for mobile inline); no "Connected projects" list above */
  triggerOnly?: boolean;
  className?: string;
}

export default function ConnectedProjectsEditor({
  element,
  onUpdated,
  triggerOnly = false,
  className = '',
}: ConnectedProjectsEditorProps) {
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [allProjects, setAllProjects] = useState<any[]>([]);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [projectLoading, setProjectLoading] = useState(false);
  const [projectError, setProjectError] = useState('');
  const { isSignedIn } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (showProjectModal && element) {
      setProjectLoading(true);
      setProjectError('');
      fetch('/api/projects')
        .then((res) => res.json())
        .then((data) => {
          setAllProjects(data.projects || []);
          setSelectedProjects(
            Array.isArray(element?.connectedProjects)
              ? element.connectedProjects.map((p: any) => p._ref || p._id)
              : []
          );
          setProjectLoading(false);
        })
        .catch(() => {
          setProjectError('Failed to load projects');
          setProjectLoading(false);
        });
    }
  }, [showProjectModal, element]);

  const handleProjectCheckbox = (projectId: string) => {
    setSelectedProjects((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    );
  };

  const handleUpdateProjects = async () => {
    if (!element?._id || !isSignedIn) return;
    setProjectLoading(true);
    setProjectError('');
    try {
      const res = await fetch('/api/connected-projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elementId: element._id, projectIds: selectedProjects }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update projects');
      setShowProjectModal(false);
      toast.success('Projects updated');
      onUpdated?.();
      router.refresh();
      if (typeof window !== 'undefined' && typeof (window as any).refreshSidebar === 'function') {
        (window as any).refreshSidebar();
      }
    } catch (err: any) {
      setProjectError(err.message || 'Failed to update projects');
    } finally {
      setProjectLoading(false);
    }
  };

  if (!element) return null;

  return (
    <div className={className}>
      {!triggerOnly && (
        <>
          <div className="section-title mb-2">Connected projects</div>
          {Array.isArray(element.connectedProjects) && element.connectedProjects.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {element.connectedProjects.map((proj: any, idx: number) => (
                <li
                  key={proj._id || proj._ref || idx}
                  className="text-sm text-selected-light dark:text-selected-dark font-[family-name:var(--font-albragrotesk)]"
                >
                  {proj.name || proj.title || 'Project'}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm text-default-light dark:text-default-dark font-[family-name:var(--font-albragrotesk)]">
              This element is not connected to any projects.
            </div>
          )}
        </>
      )}

      <div className={`flex flex-col gap-2 ${triggerOnly ? '' : 'mt-4'}`}>
        <button
          type="button"
          className={`text-sm select-none font-[family-name:var(--font-albragrotesk)] ${
            isSignedIn
              ? 'text-default-light dark:text-default-dark hover:text-selected-light dark:hover:text-selected-dark cursor-pointer'
              : 'text-default-light dark:text-default-dark cursor-not-allowed opacity-70'
          }`}
          onClick={() => isSignedIn && setShowProjectModal((v) => !v)}
          disabled={!isSignedIn}
          aria-disabled={!isSignedIn}
        >
          Update connected projects
        </button>
        {showProjectModal && (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded shadow p-4 mt-2 z-10">
            <div className="mb-2 font-semibold text-selected-light dark:text-selected-dark text-sm">
              Select projects to connect
            </div>
            {projectLoading ? (
              <div className="text-gray-400 font-[family-name:var(--font-albragrotesk)]">Loading…</div>
            ) : projectError ? (
              <div className="text-red-500 text-xs font-[family-name:var(--font-albragrotesk)]">{projectError}</div>
            ) : (
              <div
                className="flex flex-col gap-2 max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent"
                style={{ scrollbarColor: '#d1d5db00 transparent', scrollbarWidth: 'thin' }}
              >
                {allProjects.map((proj) => {
                  const selected = selectedProjects.includes(proj._id);
                  return (
                    <div
                      key={proj._id}
                      className={`px-3 py-2 rounded border cursor-pointer transition-colors duration-150 ease ${
                        selected
                          ? 'border-selected-light dark:border-selected-dark bg-gray-100 dark:bg-gray-800 text-selected-light dark:text-selected-dark'
                          : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-black text-black dark:text-white'
                      } text-sm font-[family-name:var(--font-albragrotesk)]`}
                      onClick={() => handleProjectCheckbox(proj._id)}
                      tabIndex={0}
                      role="button"
                      aria-pressed={selected}
                      onKeyDown={(e) => e.key === 'Enter' && handleProjectCheckbox(proj._id)}
                    >
                      {proj.name}
                    </div>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              className={`mt-4 text-sm font-semibold focus:outline-none bg-transparent border-none p-0 text-left font-[family-name:var(--font-albragrotesk)] ${
                isSignedIn ? 'text-selected-light dark:text-selected-dark cursor-pointer' : 'text-gray-400 cursor-not-allowed'
              }`}
              onClick={isSignedIn ? handleUpdateProjects : undefined}
              disabled={projectLoading || !isSignedIn}
              aria-disabled={!isSignedIn}
            >
              Save
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
