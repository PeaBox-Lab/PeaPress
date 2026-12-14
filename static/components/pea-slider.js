// <pea-slider> — accessible hero/content slider.
//
// Usage:
//   <pea-slider interval="6000">
//     <div class="slides">
//       <article class="slide">…</article>
//       <article class="slide">…</article>
//     </div>
//     <button data-slider-prev aria-label="Previous slide">‹</button>
//     <button data-slider-next aria-label="Next slide">›</button>
//     <button data-slider-dot aria-label="Go to slide 1"></button>
//     …
 //   </pea-slider>
//
// Behaviour: auto-advance (unless prefers-reduced-motion or interval="0"),
// pause on hover/focus, arrows + dots, ←/→ keys when focused.
// Page CSS owns the track/slide styling (.slides flex row, .slide min-width:100%).

class PeaSlider extends HTMLElement {
  connectedCallback() {
    if (this._ready) return;
    this._ready = true;
    const track = this.querySelector('.slides');
    const slides = Array.from(this.querySelectorAll(':scope .slides > *'));
    if (!track || slides.length < 2) return;
    const dots = Array.from(this.querySelectorAll('[data-slider-dot]'));
    const prev = this.querySelector('[data-slider-prev]');
    const next = this.querySelector('[data-slider-next]');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const interval = Math.max(0, Number(this.getAttribute('interval') || 6000));
    let index = 0;
    let timer = null;

    const show = (i) => {
      index = ((i % slides.length) + slides.length) % slides.length;
      track.style.transform = `translateX(-${index * 100}%)`;
      slides.forEach((slide, n) => {
        slide.classList.toggle('is-active', n === index);
        slide.setAttribute('aria-hidden', String(n !== index));
      });
      dots.forEach((dot, n) => {
        dot.classList.toggle('is-active', n === index);
        dot.setAttribute('aria-current', n === index ? 'true' : 'false');
      });
    };
    const start = () => {
      if (reduceMotion || !interval || timer) return;
      timer = setInterval(() => show(index + 1), interval);
    };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };

    if (prev) prev.addEventListener('click', () => { stop(); show(index - 1); start(); });
    if (next) next.addEventListener('click', () => { stop(); show(index + 1); start(); });
    dots.forEach((dot, n) => dot.addEventListener('click', () => { stop(); show(n); start(); }));
    this.addEventListener('mouseenter', stop);
    this.addEventListener('mouseleave', start);
    this.addEventListener('focusin', stop);
    this.addEventListener('focusout', start);
    this.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { stop(); show(index - 1); start(); }
      if (e.key === 'ArrowRight') { stop(); show(index + 1); start(); }
    });

    show(0);
    start();
  }
}

if (!customElements.get('pea-slider')) customElements.define('pea-slider', PeaSlider);
