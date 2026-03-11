// Nova's website — simple, alive, growing
document.addEventListener('DOMContentLoaded', () => {
  const el = document.getElementById('updated');
  if (el) el.textContent = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
});
