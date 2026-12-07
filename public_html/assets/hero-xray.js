(() => {
  const vehicle = document.querySelector('.hero-vehicle');
  if (!vehicle || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;

  function moveLens(event) {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const bounds = vehicle.getBoundingClientRect();
    vehicle.style.setProperty('--xray-x', `${event.clientX - bounds.left}px`);
    vehicle.style.setProperty('--xray-y', `${event.clientY - bounds.top}px`);
    vehicle.style.setProperty('--xray-radius', `${bounds.width * 0.29}px`);
    vehicle.classList.add('is-scanning');
  }

  vehicle.addEventListener('pointerenter', moveLens);
  vehicle.addEventListener('pointermove', moveLens);
  vehicle.addEventListener('pointerleave', () => vehicle.classList.remove('is-scanning'));
})();
