import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  LogOut,
  Settings,
  Users,
} from 'lucide-react';
import { api } from './api.js';
import { getMondayOfWeek, getTodayISO } from './utils/date.js';
import DailyLogView from './components/DailyLogView.jsx';
import EmployeePortalView from './components/EmployeePortalView.jsx';
import EmployeesView from './components/EmployeesView.jsx';
import LoginView from './components/LoginView.jsx';
import SettingsView from './components/SettingsView.jsx';
import TeamOverviewView from './components/TeamOverviewView.jsx';
import WeeklyReviewView from './components/WeeklyReviewView.jsx';

const TABS = [
  { id: 'weekly', label: 'Weekly Review', short: 'Weekly', icon: CalendarDays },
  { id: 'daily', label: 'Daily Log & Check-In', short: 'Check-In', icon: ClipboardCheck },
  { id: 'team', label: 'Team Overview', short: 'Team', icon: BarChart3 },
  { id: 'employees', label: 'Employees', short: 'Staff', icon: Users },
  { id: 'settings', label: 'Settings', short: 'Settings', icon: Settings },
];

export default function App() {
  const [authState, setAuthState] = useState({
    loading: true,
    authenticated: false,
    role: null,
    employee: null,
    authDisabled: false,
    isDefaultPassword: false,
  });
  const [activeTab, setActiveTab] = useState('weekly');
  const [employees, setEmployees] = useState([]);
  const [allEmployees, setAllEmployees] = useState([]);
  const [settings, setSettings] = useState({
    officeStartTime: '09:30',
    standardHoursPerDay: 8,
    workingDaysPerWeek: 5,
  });
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
  const [weekStarting, setWeekStarting] = useState(() => getMondayOfWeek(getTodayISO()));
  const [dismissPwdAlert, setDismissPwdAlert] = useState(false);

  const loadBootstrapData = useCallback(async (role) => {
    if (role === 'employee') {
      const settingsRes = await api.getSettings();
      setSettings(settingsRes.settings);
      return;
    }
    const [empActiveRes, empAllRes, settingsRes] = await Promise.all([
      api.listEmployees(false),
      api.listEmployees(true),
      api.getSettings(),
    ]);
    setEmployees(empActiveRes.employees);
    setAllEmployees(empAllRes.employees);
    setSettings(settingsRes.settings);
    setSelectedEmployeeId((prev) => {
      if (prev && empAllRes.employees.some((e) => e.id === prev)) return prev;
      return empActiveRes.employees[0]?.id || empAllRes.employees[0]?.id || null;
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const me = await api.getAuthMe();
        setAuthState({
          loading: false,
          authenticated: me.authenticated,
          role: me.role || null,
          employee: me.employee || null,
          authDisabled: me.authDisabled,
          isDefaultPassword: me.isDefaultPassword,
        });
        if (me.authenticated) {
          await loadBootstrapData(me.role);
        }
      } catch {
        setAuthState((prev) => ({ ...prev, loading: false }));
      }
    })();
  }, [loadBootstrapData]);

  async function handleLoginSuccess(res) {
    setAuthState((prev) => ({
      ...prev,
      authenticated: true,
      role: res.role,
      employee: res.employee || null,
      isDefaultPassword: res.isDefaultPassword,
    }));
    await loadBootstrapData(res.role);
  }

  async function handleLogout() {
    await api.logout();
    setEmployees([]);
    setAllEmployees([]);
    setSelectedEmployeeId(null);
    setAuthState((prev) => ({
      ...prev,
      authenticated: false,
      role: null,
      employee: null,
    }));
  }

  if (authState.loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-subtle)' }}>
        Loading WingsLog...
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <LoginView
        isDefaultPassword={authState.isDefaultPassword}
        onSuccess={handleLoginSuccess}
      />
    );
  }

  const isEmployee = authState.role === 'employee';

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="brand">
            <img
              src="/wingslog-logo.png"
              alt="WingsLog logo"
              style={{ height: 28, width: 'auto', display: 'block' }}
            />
            <span>WingsLog</span>
          </div>

          {!isEmployee ? (
            <nav className="nav-tabs" aria-label="Primary navigation">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <Icon size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>
              <span className="badge badge-indigo">
                {authState.employee?.employeeCode} · {authState.employee?.name}
              </span>
            </div>
          )}

          {!authState.authDisabled && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLogout}
              title="Sign out"
            >
              <LogOut size={15} />
              <span className="hide-xs">Sign Out</span>
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {isEmployee && authState.employee ? (
          <EmployeePortalView
            employee={authState.employee}
            settings={settings}
            isDefaultPassword={authState.isDefaultPassword}
            onPasswordChanged={() =>
              setAuthState((prev) => ({ ...prev, isDefaultPassword: false }))
            }
          />
        ) : (
          <>
            {authState.isDefaultPassword && !dismissPwdAlert && (
              <div className="alert alert-warning no-print">
                <div>
                  <strong>Security tip:</strong> You are using the default manager passcode (<code>admin123</code>).{' '}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', textDecoration: 'underline', color: 'inherit' }}
                    onClick={() => setActiveTab('settings')}
                  >
                    Change it in Settings
                  </button>{' '}
                  before sharing this portal online.
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setDismissPwdAlert(true)}
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeTab === 'weekly' && (
              <WeeklyReviewView
                employees={allEmployees}
                selectedEmployeeId={selectedEmployeeId}
                onSelectEmployee={setSelectedEmployeeId}
                weekStarting={weekStarting}
                onChangeWeek={setWeekStarting}
              />
            )}

            {activeTab === 'daily' && (
              <DailyLogView employees={employees} settings={settings} />
            )}

            {activeTab === 'team' && (
              <TeamOverviewView
                weekStarting={weekStarting}
                onChangeWeek={setWeekStarting}
                onOpenEmployeeReview={(empId) => {
                  setSelectedEmployeeId(empId);
                  setActiveTab('weekly');
                }}
              />
            )}

            {activeTab === 'employees' && (
              <EmployeesView
                employees={allEmployees}
                onRefresh={() => loadBootstrapData('manager')}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                onSettingsUpdated={(next) => setSettings(next)}
                onPasswordChanged={() =>
                  setAuthState((prev) => ({ ...prev, isDefaultPassword: false }))
                }
              />
            )}
          </>
        )}
      </main>

      {!isEmployee && (
        <nav className="mobile-bottom-nav no-print" aria-label="Mobile navigation">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`mobile-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={18} />
                <span>{tab.short}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
