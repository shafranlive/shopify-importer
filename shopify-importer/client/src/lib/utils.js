export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export function formatDuration(ms) {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

export function getStatusColor(status) {
  switch (status) {
    case 'success': return 'text-success';
    case 'failed': return 'text-error';
    case 'running': return 'text-info';
    case 'queued': return 'text-foreground-2';
    case 'partial': return 'text-warning';
    default: return 'text-foreground-3';
  }
}

export function getStatusBg(status) {
  switch (status) {
    case 'success': return 'bg-success/10 text-success border-success/20';
    case 'failed': return 'bg-error/10 text-error border-error/20';
    case 'running': return 'bg-info/10 text-info border-info/20';
    case 'queued': return 'bg-surface-3 text-foreground-2 border-border';
    case 'partial': return 'bg-warning/10 text-warning border-warning/20';
    default: return 'bg-surface-3 text-foreground-3 border-border';
  }
}

export function getSourceBadge(type) {
  switch (type) {
    case 'shopify': return { label: 'Shopify', class: 'bg-[#96BF48]/10 text-[#96BF48] border-[#96BF48]/20' };
    case 'woocommerce': return { label: 'WooCommerce', class: 'bg-[#7F54B3]/10 text-[#a78bda] border-[#7F54B3]/20' };
    case 'amazon': return { label: 'Amazon', class: 'bg-[#FF9900]/10 text-[#FF9900] border-[#FF9900]/20' };
    case 'generic': return { label: 'Generic', class: 'bg-surface-3 text-foreground-2 border-border' };
    default: return { label: type || 'Unknown', class: 'bg-surface-3 text-foreground-3 border-border' };
  }
}

export function truncateUrl(url, maxLen = 50) {
  if (!url) return '';
  if (url.length <= maxLen) return url;
  return url.substring(0, maxLen) + '...';
}
