import {
  FileText,
  FileSpreadsheet,
  FileImage,
  LayoutDashboard,
  Upload,
  FolderOpen,
  Clock,
  History,
  SlidersHorizontal,
  FileCheck2,
  Settings,
  GitCompare,
  Layers,
  ChevronLeft,
  ChevronRight,
  FileCode2,
} from 'lucide-react';
import { ActiveDocument, BrandingConfig, FileKind, NavSection, ReviewHistoryEntry } from '../types';
import { formatDate } from '../utils/documentParser';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  branding: BrandingConfig;
  recentDocs: ActiveDocument[];
  history: ReviewHistoryEntry[];
  activeDocId?: string;
  onOpenRecentDoc: (doc: ActiveDocument) => void;
  onOpenHistoryEntry: (entry: ReviewHistoryEntry) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function FileIcon({ kind, className }: { kind: FileKind; className?: string }) {
  switch (kind) {
    case 'excel':
      return <FileSpreadsheet className={className} />;
    case 'image':
      return <FileImage className={className} />;
    case 'text':
      return <FileCode2 className={className} />;
    default:
      return <FileText className={className} />;
  }
}

export function Sidebar({
  activeNav,
  onSelectNav,
  collapsed,
  onToggleCollapse,
  branding,
  recentDocs,
  history,
  activeDocId,
  onOpenRecentDoc,
  onOpenHistoryEntry,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'upload', label: 'Upload Document', icon: Upload },
    { id: 'workspace', label: 'Document Workspace', icon: FolderOpen },
    { id: 'recent', label: 'Recent Files', icon: Clock },
    { id: 'history', label: 'Review History', icon: History },
    { id: 'parameters', label: 'Review Parameters', icon: SlidersHorizontal },
    { id: 'templates', label: 'Report Templates', icon: FileCheck2 },
    { id: 'comparison', label: 'Compare Versions', icon: GitCompare },
    { id: 'batch', label: 'Batch Review', icon: Layers },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNav = (id: NavSection) => {
    onSelectNav(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside
      className={`flex h-full flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900 ${
        collapsed ? 'w-[72px]' : 'w-[264px]'
      }`}
    >
      {/* Brand lockup */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.schoolName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 object-contain"
              />
            ) : (
              <span className="font-display text-xs font-bold text-[#0F294A] dark:text-blue-300">CS</span>
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold tracking-tight text-[#0F294A] dark:text-white">
                Choithram AI Review
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Academic Intelligence
              </div>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:flex"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3">
        <div className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'bg-[#0F294A] text-white dark:bg-blue-600 dark:text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>

        {/* Recent Files section directly inside Sidebar */}
        {!collapsed && (
          <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between px-2.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Recent Files
              </span>
              <button
                type="button"
                onClick={() => handleNav('recent')}
                className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                View all
              </button>
            </div>
            <div className="space-y-1">
              {recentDocs.slice(0, 4).map((doc) => {
                const isCurrent = activeDocId === doc.id && activeNav === 'workspace';
                const status = doc.report?.reviewStatus || 'Pending';
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      onOpenRecentDoc(doc);
                      onCloseMobile();
                    }}
                    className={`group flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isCurrent
                        ? 'bg-blue-50 text-[#0F294A] dark:bg-blue-950/60 dark:text-blue-200'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <FileIcon
                      kind={doc.fileKind}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                        {doc.metadata.documentTitle || doc.fileName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="uppercase">{doc.fileKind}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{status}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{formatDate(doc.uploadedAt).slice(0, 6)}</span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {recentDocs.length === 0 &&
                history.slice(0, 3).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      onOpenHistoryEntry(entry);
                      onCloseMobile();
                    }}
                    className="group flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <FileIcon
                      kind={entry.fileKind}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                        {entry.documentName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="uppercase">{entry.fileKind}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{entry.status}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(entry.reviewDate).slice(0, 6)}</span>
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}
      </nav>

      {/* Bottom campus summary */}
      {!collapsed && (
        <div className="shrink-0 border-t border-slate-200 px-3.5 py-3 dark:border-slate-800">
          <div className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-300">
            {branding.schoolName}
          </div>
          <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
            {branding.campusName}
          </div>
        </div>
      )}
    </aside>
  );

  return (
    <>
      <div className="hidden h-full shrink-0 lg:block">{sidebarContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
