import React from 'react';
import { t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
import {
	IconAlerts,
	IconChevronLeft,
	IconChevronRight,
	IconClients,
	IconCompare,
	IconDevices,
	IconDiagnose,
	IconEnterprise,
	IconSettings,
	IconTopology,
	IconTraffic,
	IconWiring,
} from './Icons';

export type SidebarTab = 'topology' | 'devices' | 'clients' | 'traffic' | 'alerts' | 'diagnose' | 'compare' | 'wiring' | 'enterprise' | 'settings';

interface NavItem {
  id: SidebarTab;
  label: string;
  Icon: React.FC<{ size?: number; className?: string }>;
  badge?: number;
}

interface Props {
  open: boolean;
  activeTab: SidebarTab;
  warningCount: number;
  /** Open root incidents (critical + warning) from the snapshot (P7); undefined hides the tab badge. */
  diagnoseCount?: number;
  /** False hides the Diagnose tab (network intelligence not running). */
  showDiagnose?: boolean;
  /** False hides the Enterprise tab (no module registered). */
  showEnterprise?: boolean;
  onToggle: () => void;
  onTabChange: (tab: SidebarTab) => void;
}

export function Sidebar({ open, activeTab, warningCount, diagnoseCount, showDiagnose = true, showEnterprise = false, onToggle, onTabChange }: Props) {
  useLanguage();
  const items: NavItem[] = [
    { id: 'topology', label: tr("m_9feac51e9d39"),  Icon: IconTopology },
    { id: 'devices',  label: tr("m_91ba78726eec"),     Icon: IconDevices },
    { id: 'wiring',   label: tr("m_554fccf0eec1"), Icon: IconWiring },
    { id: 'clients',  label: tr("m_65a7256542c3"),    Icon: IconClients },
    { id: 'traffic',  label: tr("m_4876efb7ff7c"),    Icon: IconTraffic },
    { id: 'alerts',   label: tr("m_0640f8d776dd"),     Icon: IconAlerts,  badge: warningCount > 0 ? warningCount : undefined },
    ...(showDiagnose
      ? [{ id: 'diagnose' as const, label: tr("m_64dd65edfeaa"), Icon: IconDiagnose, badge: diagnoseCount && diagnoseCount > 0 ? diagnoseCount : undefined }]
      : []),
    { id: 'compare',  label: tr("m_79a63c24b8cc"),  Icon: IconCompare },
    ...(showEnterprise ? [{ id: 'enterprise' as const, label: tr("m_3fbe5ed156f1"), Icon: IconEnterprise }] : []),
    { id: 'settings', label: tr('settings.short'),     Icon: IconSettings },
  ];

  return (
    <div className={`topo-sidebar${open ? ' open' : ''}`}>
      {/* Toggle button */}
      <button className="sidebar-toggle" onClick={onToggle} title={open ? tr("m_5503d6ae1ee4") : tr("m_b68cf2cea9a4")}>
        {open ? <IconChevronLeft size={16} /> : <IconChevronRight size={16} />}
      </button>

      {/* Navigation items */}
      <nav className="sidebar-nav">
        {items.map(({ id, label, Icon, badge }) => (
          <button
            key={id}
            className={`sidebar-item${activeTab === id ? ' active' : ''}`}
            title={!open ? label : undefined}
            aria-label={badge ? `${label} (${badge})` : label}
            onClick={() => onTabChange(id)}
          >
            <span
              className="sidebar-item__icon sidebar-item__icon-badge"
              data-count={badge ?? 0}
            >
              <Icon size={18} />
            </span>
            <span className="sidebar-item__label">{label}</span>
            {badge != null && badge > 0 && (
              <span className="sidebar-badge">{badge}</span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
