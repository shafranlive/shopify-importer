import { useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import Dashboard from './pages/Dashboard';
import Stores from './pages/Stores';
import Import from './pages/Import';
import History from './pages/History';
import Reports from './pages/Reports';
import Logs from './pages/Logs';
import Devices from './pages/Devices';
import Settings from './pages/Settings';
import Scan from './pages/Scan';
import Publish from './pages/Publish';
import { getStores, getSummary, getStoreReports, getErrors } from './lib/api';

export default function App() {
  useEffect(() => {
    Promise.allSettled([getStores(), getSummary(), getStoreReports(), getErrors()]).catch(() => {});
  }, []);

  return (
    <Layout>
      <Routes>
        <Route path="/"         element={<Dashboard />} />
        <Route path="/stores"   element={<Stores />}    />
        <Route path="/import"   element={<Import />}    />
        <Route path="/history"  element={<History />}   />
        <Route path="/reports"  element={<Reports />}   />
        <Route path="/devices"  element={<Devices />}   />
        <Route path="/logs"     element={<Logs />}      />
        <Route path="/scan"     element={<Scan />}      />
        <Route path="/publish"  element={<Publish />}   />
        <Route path="/settings" element={<Settings />}  />
      </Routes>
    </Layout>
  );
}
