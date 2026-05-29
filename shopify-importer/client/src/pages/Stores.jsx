import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit2, CheckCircle, XCircle, RefreshCw, ExternalLink, Store, Eye, EyeOff, TrendingUp } from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Skeleton } from '../components/ui/Skeleton';
import { Modal } from '../components/ui/Modal';
import { Table, Thead, Tbody, Th, Tr, Td } from '../components/ui/Table';
import { getStores, createStore, deleteStore, testStore, updateStore } from '../lib/api';
import { formatDate, cn } from '../lib/utils';

function StoreForm({ store, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: store?.name || '',
    url: store?.url || '',
    access_token: store?.access_token || '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showToken, setShowToken] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.url || !form.access_token) {
      setError('All fields are required');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await onSave(form);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to save store');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <Input
        label="Store Name"
        placeholder="My Shopify Store"
        value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
      />
      <Input
        label="Store URL"
        placeholder="https://your-store.myshopify.com"
        value={form.url}
        onChange={(e) => setForm({ ...form, url: e.target.value })}
      />
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-foreground-2 uppercase tracking-wide">Admin API Access Token</label>
        <div className="relative">
          <input
            type={showToken ? 'text' : 'password'}
            placeholder="shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            value={form.access_token}
            onChange={(e) => setForm({ ...form, access_token: e.target.value })}
            className="w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light focus:ring-1 pr-10 font-mono"
            style={{ '--tw-ring-color': 'var(--focus-ring)' }}
          />
          <button
            type="button"
            onClick={() => setShowToken(!showToken)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground-3 hover:text-foreground"
          >
            {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <p className="text-xs text-foreground-3">Found in Shopify Admin → Settings → Apps → Private apps or Custom apps</p>
      </div>
      {error && (
        <div className="bg-error/10 border border-error/20 rounded-lg p-3 text-xs text-error">{error}</div>
      )}
      <div className="flex gap-2 pt-2">
        <Button type="submit" loading={loading} className="flex-1">
          {store ? 'Update Store' : 'Connect Store'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export default function Stores() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editStore, setEditStore] = useState(null);
  const [testing, setTesting] = useState({});
  const [testResults, setTestResults] = useState({});

  const load = () => {
    setLoading(true);
    getStores().then(setStores).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleAdd = async (form) => {
    await createStore(form);
    setShowAdd(false);
    load();
  };

  const handleEdit = async (form) => {
    await updateStore(editStore.id, form);
    setEditStore(null);
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this store? This will not delete any import history.')) return;
    await deleteStore(id);
    load();
  };

  const handleTest = async (store) => {
    setTesting((t) => ({ ...t, [store.id]: true }));
    try {
      const result = await testStore(store.id);
      setTestResults((r) => ({ ...r, [store.id]: result }));
      setTimeout(() => setTestResults((r) => { const n = { ...r }; delete n[store.id]; return n; }), 5000);
    } catch {
      setTestResults((r) => ({ ...r, [store.id]: { connected: false, error: 'Request failed' } }));
    } finally {
      setTesting((t) => { const n = { ...t }; delete n[store.id]; return n; });
    }
  };

  return (
    <Page>
      <PageHeader
        title="Connected Stores"
        subtitle="Manage your Shopify store connections"
        actions={
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="w-4 h-4" />
            Add Store
          </Button>
        }
      />

      {loading ? (
        <>
          {/* Mobile skeleton */}
          <div className="sm:hidden space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="space-y-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-lg" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-7 w-16 rounded-lg" />
                  <Skeleton className="h-7 w-16 rounded-lg" />
                  <Skeleton className="h-7 w-16 rounded-lg" />
                </div>
              </Card>
            ))}
          </div>
          {/* Desktop skeleton */}
          <Card className="p-0 overflow-hidden hidden sm:block">
            <Table>
              <Thead>
                <Th>Store</Th><Th>URL</Th><Th>Imports</Th><Th>Success</Th>
                <Th>Failed</Th><Th>Last Used</Th><Th>Status</Th><Th>Actions</Th>
              </Thead>
              <Tbody>
                {Array.from({ length: 6 }).map((_, row) => (
                  <tr key={`store-sk-${row}`}>
                    {Array.from({ length: 8 }).map((__, col) => (
                      <td key={`store-sk-${row}-${col}`} className="px-4 py-3">
                        <Skeleton className="h-3 w-full max-w-[110px]" />
                      </td>
                    ))}
                  </tr>
                ))}
              </Tbody>
            </Table>
          </Card>
        </>
      ) : stores.length === 0 ? (
        <Card className="text-center py-16">
          <Store className="w-10 h-10 text-foreground-3 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground mb-1">No stores connected</p>
          <p className="text-xs text-foreground-3 mb-4">Add your first Shopify store to start importing products</p>
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="w-4 h-4" />
            Add Store
          </Button>
        </Card>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="sm:hidden space-y-3">
            {stores.map((store) => (
              <Card key={store.id} className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4 text-foreground-3" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <div className={cn('w-2 h-2 rounded-full shrink-0', store.is_active ? 'bg-success' : 'bg-foreground-3')} />
                      <p className="text-sm font-semibold text-foreground truncate">{store.name}</p>
                    </div>
                    <a href={store.url} target="_blank" rel="noreferrer" className="text-xs text-foreground-3 font-mono flex items-center gap-1 truncate hover:text-foreground">
                      {store.url.replace('https://', '')}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                  {testResults[store.id] && (
                    <span className={cn('text-xs flex items-center gap-1 shrink-0', testResults[store.id].connected ? 'text-success' : 'text-error')}>
                      {testResults[store.id].connected
                        ? <><CheckCircle className="w-3.5 h-3.5" />OK</>
                        : <><XCircle className="w-3.5 h-3.5" />Fail</>}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: 'Imports', value: store.total_imports || 0, color: 'text-foreground' },
                    { label: 'Success', value: store.success_count || 0, color: 'text-success' },
                    { label: 'Failed',  value: store.failed_count  || 0, color: 'text-error'   },
                  ].map((s) => (
                    <div key={s.label} className="bg-surface-2 rounded-lg py-2">
                      <p className={cn('text-base font-bold tabular-nums', s.color)}>{s.value}</p>
                      <p className="text-xs text-foreground-3">{s.label}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-foreground-3">Last used: {formatDate(store.last_used_at)}</p>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" loading={testing[store.id]} onClick={() => handleTest(store)}>
                    <RefreshCw className="w-3.5 h-3.5" /> Test
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditStore(store)}>
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => handleDelete(store.id)} className="ml-auto text-error/70 hover:text-error hover:bg-error/10">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop table */}
          <Card className="p-0 overflow-hidden hidden sm:block">
            <Table>
              <Thead>
                <Th>Store</Th>
                <Th>URL</Th>
                <Th>Imports</Th>
                <Th>Success</Th>
                <Th>Failed</Th>
                <Th>Last Used</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </Thead>
              <Tbody>
                {stores.map((store) => (
                  <Tr key={store.id}>
                    <Td>
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${store.is_active ? 'bg-success' : 'bg-foreground-3'}`} />
                        <span className="text-foreground font-medium text-sm">{store.name}</span>
                      </div>
                    </Td>
                    <Td>
                      <a href={store.url} target="_blank" rel="noreferrer" className="text-foreground-2 hover:text-foreground flex items-center gap-1 text-xs font-mono">
                        {store.url.replace('https://', '')}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </Td>
                    <Td><span className="tabular-nums">{store.total_imports || 0}</span></Td>
                    <Td><span className="text-success tabular-nums">{store.success_count || 0}</span></Td>
                    <Td><span className="text-error tabular-nums">{store.failed_count || 0}</span></Td>
                    <Td><span className="text-xs">{formatDate(store.last_used_at)}</span></Td>
                    <Td>
                      {testResults[store.id] ? (
                        <span className={`inline-flex items-center gap-1 text-xs ${testResults[store.id].connected ? 'text-success' : 'text-error'}`}>
                          {testResults[store.id].connected
                            ? <><CheckCircle className="w-3.5 h-3.5" />Connected</>
                            : <><XCircle className="w-3.5 h-3.5" />Failed</>}
                        </span>
                      ) : (
                        <span className="text-xs text-foreground-3">—</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="ghost" loading={testing[store.id]} onClick={() => handleTest(store)} title="Test connection">
                          <RefreshCw className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => setEditStore(store)} title="Edit">
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(store.id)} title="Delete" className="text-error/70 hover:text-error hover:bg-error/10">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Card>
        </>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Connect New Store">
        <StoreForm onSave={handleAdd} onCancel={() => setShowAdd(false)} />
      </Modal>

      <Modal open={!!editStore} onClose={() => setEditStore(null)} title="Edit Store">
        {editStore && <StoreForm store={editStore} onSave={handleEdit} onCancel={() => setEditStore(null)} />}
      </Modal>
    </Page>
  );
}
