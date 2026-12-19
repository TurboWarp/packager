import P4 from './P4.svelte';

const app = new P4({
  target: document.getElementById('app')
});

document.body.setAttribute('p4-loaded', '');

// Remove the service worker that older versions installed
if (!process.env.STANDALONE && 'serviceWorker' in navigator) {
  const oldWorkerURL = new URL('sw.js', location.href).href;
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      const worker = registration.active || registration.waiting || registration.installing;
      if (worker && worker.scriptURL === oldWorkerURL) {
        registration.unregister();
      }
    }
  });
  caches.keys().then((keys) => {
    for (const key of keys) {
      if (key.startsWith('p4-')) {
        caches.delete(key);
      }
    }
  });
}
