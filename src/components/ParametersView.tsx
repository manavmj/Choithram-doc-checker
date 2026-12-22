import { useState } from 'react';
import { Plus, Trash2, Check, Eye } from 'lucide-react';
import {
  DocumentCategory,
  IssueSeverity,
  ReportLanguage,
  ReviewProfile,
} from '../types';
import { ALL_REVIEW_PARAMETERS, DOCUMENT_CATEGORIES } from '../data/defaults';

interface ParametersViewProps {
  profiles: ReviewProfile[];
  onSaveProfiles: (profiles: ReviewProfile[]) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ParametersView({ profiles, onSaveProfiles, onNotify }: ParametersViewProps) {
  const [selectedId, setSelectedId] = useState(profiles[0]?.id || '');
  const activeProfile = profiles.find((p) => p.id === selectedId) || profiles[0];

  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleDesc, setNewRuleDesc] = useState('');
  const [newRuleSev, setNewRuleSev] = useState<IssueSeverity>('major');
  const [newSection, setNewSection] = useState('');

  if (!activeProfile) return null;

  const updateActive = (updater: (p: ReviewProfile) => ReviewProfile) => {
    onSaveProfiles(profiles.map((p) => (p.id === activeProfile.id ? updater(p) : p)));
  };

  const createProfile = () => {
    const id = `profile-${Date.now()}`;
    const created: ReviewProfile = {
      id,
      name: `Custom Profile ${profiles.length + 1}`,
      description: 'Custom academic review rules and scoring weights.',
      targetCategory: 'Lesson Plan',
      preferredLanguage: 'en',
      expectedFormatting: 'Clean headings, consistent fonts, aligned margins, complete headers.',
      mandatorySections: ['Title & Metadata', 'Objectives / Summary', 'Sign-off'],
      parameters: ALL_REVIEW_PARAMETERS.map((p) => ({ ...p })),
      customRules: [],
      isDefault: false,
    };
    onSaveProfiles([...profiles, created]);
    setSelectedId(id);
    onNotify('New review profile created.', 'success');
  };

  const deleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const next = profiles.filter((p) => p.id !== id);
    onSaveProfiles(next);
    setSelectedId(next[0].id);
    onNotify('Profile removed.', 'info');
  };

  const addCustomRule = () => {
    if (!newRuleTitle.trim() || !newRuleDesc.trim()) return;
    updateActive((p) => ({
      ...p,
      customRules: [
        ...p.customRules,
        {
          id: `rule-${Date.now()}`,
          title: newRuleTitle.trim(),
          description: newRuleDesc.trim(),
          severity: newRuleSev,
          enabled: true,
        },
      ],
    }));
    setNewRuleTitle('');
    setNewRuleDesc('');
    onNotify('Custom rule added to profile.', 'success');
  };

  const addMandatorySection = () => {
    if (!newSection.trim()) return;
    updateActive((p) => ({
      ...p,
      mandatorySections: [...p.mandatorySections, newSection.trim()],
    }));
    setNewSection('');
  };

  const groups: Array<'Language' | 'Formatting & Layout' | 'Academic Quality' | 'Compliance'> = [
    'Language',
    'Formatting & Layout',
    'Academic Quality',
    'Compliance',
  ];

  const totalWeight = activeProfile.parameters
    .filter((p) => p.enabled)
    .reduce((sum, p) => sum + p.weight, 0);

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
            Custom Review Parameters
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure all 23 academic review criteria, scoring weights, mandatory sections, and reusable review profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={createProfile}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163a66] whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          New Profile
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Profile Selector List */}
        <div className="space-y-2 lg:col-span-3">
          {profiles.map((p) => {
            const active = p.id === activeProfile.id;
            return (
              <div
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'border-[#0F294A] bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {p.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {p.targetCategory} · {p.parameters.filter((x) => x.enabled).length} criteria
                    </div>
                  </div>
                  {!p.isDefault && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteProfile(p.id);
                      }}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Profile Editor */}
        <div className="space-y-5 lg:col-span-9">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Profile Name
                </label>
                <input
                  type="text"
                  value={activeProfile.name}
                  onChange={(e) => updateActive((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Document Category
                </label>
                <select
                  value={activeProfile.targetCategory}
                  onChange={(e) =>
                    updateActive((p) => ({ ...p, targetCategory: e.target.value as DocumentCategory }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Preferred Language
                </label>
                <select
                  value={activeProfile.preferredLanguage}
                  onChange={(e) =>
                    updateActive((p) => ({ ...p, preferredLanguage: e.target.value as ReportLanguage }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="both">English & Hindi</option>
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Expected Formatting Rules
              </label>
              <textarea
                rows={2}
                value={activeProfile.expectedFormatting}
                onChange={(e) => updateActive((p) => ({ ...p, expectedFormatting: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          {/* 23 Review Parameters by Group */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Review Categories & Scoring Weights
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Total active weight: {totalWeight}
              </span>
            </div>

            <div className="space-y-5">
              {groups.map((grp) => {
                const items = activeProfile.parameters.filter((p) => p.group === grp);
                return (
                  <div key={grp}>
                    <h3 className="mb-2 text-xs font-semibold text-[#0F294A] dark:text-blue-300">
                      {grp}
                    </h3>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {items.map((param) => (
                        <div
                          key={param.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={param.enabled}
                              onChange={(e) =>
                                updateActive((p) => ({
                                  ...p,
                                  parameters: p.parameters.map((x) =>
                                    x.id === param.id ? { ...x, enabled: e.target.checked } : x
                                  ),
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-blue-600"
                            />
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {param.label}
                            </span>
                            <span className="text-[11px] text-slate-400">({param.labelHi})</span>
                            {param.requiresVisual && (
                              <span
                                title="Evaluated using rendered page images when available"
                                className="inline-flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400"
                              >
                                <Eye className="h-3 w-3" />
                                Visual
                              </span>
                            )}
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500">Weight</span>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              disabled={!param.enabled}
                              value={param.weight}
                              onChange={(e) =>
                                updateActive((p) => ({
                                  ...p,
                                  parameters: p.parameters.map((x) =>
                                    x.id === param.id
                                      ? { ...x, weight: Math.max(0, Math.min(20, Number(e.target.value) || 0)) }
                                      : x
                                  ),
                                }))
                              }
                              className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mandatory Sections & Custom Rules */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Mandatory Document Sections
              </h2>
              <ul className="mt-3 space-y-1.5">
                {activeProfile.mandatorySections.map((sec, idx) => (
                  <li
                    key={`${sec}-${idx}`}
                    className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-800"
                  >
                    <span className="text-slate-700 dark:text-slate-300">{sec}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateActive((p) => ({
                          ...p,
                          mandatorySections: p.mandatorySections.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newSection}
                  onChange={(e) => setNewSection(e.target.value)}
                  placeholder="Add required section..."
                  onKeyDown={(e) => e.key === 'Enter' && addMandatorySection()}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={addMandatorySection}
                  className="rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Custom Rules
              </h2>
              <div className="mt-3 space-y-2">
                {activeProfile.customRules.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-md border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{r.title}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                          {r.severity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActive((p) => ({
                              ...p,
                              customRules: p.customRules.filter((x) => x.id !== r.id),
                            }))
                          }
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{r.description}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    placeholder="Rule title"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <select
                    value={newRuleSev}
                    onChange={(e) => setNewRuleSev(e.target.value as IssueSeverity)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="critical">Critical</option>
                    <option value="major">Major</option>
                    <option value="minor">Minor</option>
                    <option value="suggestion">Suggestion</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={newRuleDesc}
                  onChange={(e) => setNewRuleDesc(e.target.value)}
                  placeholder="Describe what reviewers/AI should check..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={addCustomRule}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
                >
                  <Check className="h-3.5 w-3.5" />
                  Add Rule
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
