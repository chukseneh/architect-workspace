import { DashboardPage } from './pages/DashboardPage';
import { SimulatorPage } from './pages/SimulatorPage';
import type { IcbDashboardEntry } from './services/dashboardApi';

/**
 * Placeholder until a backend endpoint exists that assembles live ICB
 * entries from ingestion (STORY-001/002/012) — this walking skeleton only
 * proves the frontend genuinely fetches from and renders
 * POST /api/dashboard/snapshot, not that real operational data flows in
 * yet. Flagged in PROGRESS.md as the next gap, not hidden here.
 */
const DEMO_ENTRIES: IcbDashboardEntry[] = [
  { icbName: 'NHS Leeds ICB', currentOpelLevel: 1, forecastedPressureLevel: 'Low' },
  { icbName: 'NHS South East London ICB', currentOpelLevel: 4, forecastedPressureLevel: 'Critical' },
];

function App() {
  return (
    <>
      <header className="app-header">
        <div className="app-header__inner">
          <div className="app-header__brand">
            <span className="app-header__mark" aria-hidden="true">
              N
            </span>
            <div>
              <p className="app-header__eyebrow">NEXUS AI · Executive Command Dashboard</p>
              <h1>AI Healthcare Operations Command Centre</h1>
            </div>
          </div>
          <span className="app-header__badge">Sample data · not live</span>
        </div>
      </header>
      <main className="app-main">
        <DashboardPage entries={DEMO_ENTRIES} />
        <SimulatorPage entries={DEMO_ENTRIES} />
      </main>
    </>
  );
}

export default App;
