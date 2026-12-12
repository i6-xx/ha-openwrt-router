import { t as tr } from "../i18n/index.ts";
import { useLanguage } from "../i18n/react.ts";
import { NodeStatus } from '../types';

export function StatusDot({ status }: { status: NodeStatus }) {
  useLanguage();
  return <span className={`status-dot ${status}`} />;
}

export function statusLabel(status: NodeStatus): string {
  return status === 'online' ? tr("m_0d21bd52022c") : status === 'warning' ? tr("m_48078085b727") : tr("m_a1794783aab7");
}
