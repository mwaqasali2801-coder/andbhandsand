window.Motion = (() => {
  let locoScroll = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let scrollVelocity = 0;
  let marqueeTweens = [];

  function initLoader() {
    const loader = document.getElementById('page-loader');
    const bar = document.getElementById('loader-bar');
    if (!loader) return;

    if (reducedMotion || !window.gsap) {
      loader.style.display = 'none';
      return;
    }

    const tl = window.gsap.timeline({
      onComplete: () => {
        loader.style.display = 'none';
      },
    });
    tl.to(bar, { width: '100%', duration: 0.45, ease: 'power2.out' }).to(loader, {
      yPercent: -100,
      duration: 0.48,
      ease: 'power3.inOut',
    });
  }

  function initCustomCursor() {
    if (reducedMotion || window.matchMedia('(pointer: coarse)').matches) return;
    const dot = document.getElementById('cursor-dot');
    const ring = document.getElementById('cursor-ring');
    if (!dot || !ring || !window.gsap) return;

    let visible = false;
    window.addEventListener('mousemove', (e) => {
      if (!visible) {
        dot.style.opacity = '1';
        ring.style.opacity = '1';
        visible = true;
      }
      window.gsap.to(dot, { x: e.clientX, y: e.clientY, duration: 0.08 });
      window.gsap.to(ring, { x: e.clientX, y: e.clientY, duration: 0.24, ease: 'power2.out' });
    });

    document.addEventListener('mouseover', (e) => {
      if (e.target.closest('a, button, .product-card')) {
        ring.style.width = '46px';
        ring.style.height = '46px';
        ring.style.borderColor = '#16A34A';
      } else {
        ring.style.width = '32px';
        ring.style.height = '32px';
        ring.style.borderColor = 'rgba(22, 163, 74, 0.45)';
      }
    });
  }

  function initLocomotiveAndScrollTrigger() {
    const container = document.querySelector('[data-scroll-container]');
    if (!container || reducedMotion || typeof window.LocomotiveScroll === 'undefined') {
      initHeaderScrollFallback();
      return;
    }

    if (locoScroll) {
      locoScroll.destroy();
      locoScroll = null;
    }

    locoScroll = new window.LocomotiveScroll({
      el: container,
      smooth: true,
      multiplier: 0.95,
      smartphone: { smooth: false },
      tablet: { smooth: false },
    });

    if (window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);

      locoScroll.on('scroll', (args) => {
        window.ScrollTrigger.update();
        const header = document.getElementById('site-header');
        if (header) {
          header.classList.toggle('scrolled', (args?.scroll?.y || 0) > 40);
        }
        if (args?.delta) {
          scrollVelocity = Math.min(3, Math.abs(args.delta.y - (args.scroll.y || 0)) * 0.04);
        }
      });

      window.ScrollTrigger.scrollerProxy(container, {
        scrollTop(value) {
          if (arguments.length && locoScroll) {
            locoScroll.scrollTo(value, { duration: 0, disableLerp: true });
            return value;
          }
          return locoScroll ? locoScroll.scroll.instance.scroll.y : window.scrollY;
        },
        getBoundingClientRect() {
          return { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight };
        },
        pinType: container.style.transform ? 'transform' : 'fixed',
      });

      window.ScrollTrigger.addEventListener('refresh', () => locoScroll && locoScroll.update());
      window.ScrollTrigger.refresh();
    }
  }

  function initHeaderScrollFallback() {
    window.addEventListener('scroll', () => {
      const header = document.getElementById('site-header');
      if (header) header.classList.toggle('scrolled', window.scrollY > 40);
    });
  }

  function refreshScroll(scrollToTop = false) {
    if (scrollToTop) {
      if (locoScroll) locoScroll.scrollTo(0, { duration: 0, disableLerp: true });
      else window.scrollTo({ top: 0 });
    }
    setTimeout(() => {
      if (locoScroll) locoScroll.update();
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    }, 60);
  }

  function initMarquees() {
    marqueeTweens.forEach((t) => t.kill());
    marqueeTweens = [];
    if (reducedMotion || !window.gsap) return;

    document.querySelectorAll('.marquee-track').forEach((track) => {
      const reverse = track.dataset.direction === 'reverse';
      const tween = window.gsap.fromTo(
        track,
        { xPercent: reverse ? -50 : 0 },
        {
          xPercent: reverse ? 0 : -50,
          duration: reverse ? 24 : 20,
          ease: 'none',
          repeat: -1,
        }
      );

      const band = track.closest('.marquee-band');
      if (band) {
        band.addEventListener('mouseenter', () => tween.pause());
        band.addEventListener('mouseleave', () => tween.play());
      }
      marqueeTweens.push(tween);
    });

    // Subtle scroll-velocity boost
    if (!window._memonTickerBound) {
      window._memonTickerBound = true;
      window.gsap.ticker.add(() => {
        scrollVelocity *= 0.92;
        const speed = 1 + scrollVelocity;
        marqueeTweens.forEach((t) => t.timeScale(speed));
      });
    }
  }

  function animateEntrance() {
    if (reducedMotion || !window.gsap) return;
    const scroller = locoScroll ? '[data-scroll-container]' : undefined;

    window.gsap.from('.hero-stagger', {
      y: 26,
      opacity: 0,
      duration: 0.65,
      stagger: 0.08,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
    });

    window.gsap.to('.hero-float', {
      y: -10,
      duration: 2.6,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    if (window.ScrollTrigger) {
      document.querySelectorAll('.reveal-grid').forEach((grid) => {
        const cards = grid.querySelectorAll('.reveal-item');
        if (!cards.length) return;
        window.gsap.from(cards, {
          y: 24,
          opacity: 0,
          duration: 0.5,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: grid,
            scroller,
            start: 'top 88%',
            once: true,
          },
        });
      });
    }

    initMarquees();
    bindCardTilt();
  }

  function bindCardTilt() {
    if (reducedMotion || window.matchMedia('(pointer: coarse)').matches) return;
    document.querySelectorAll('.product-card').forEach((card) => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        card.style.transform = `perspective(900px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 4).toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }

  function flyToCart(sourceEl) {
    if (reducedMotion || !window.gsap || !sourceEl) return;
    const target = document.getElementById('cart-open-btn');
    if (!target) return;
    const s = sourceEl.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.style.cssText = `
      position:fixed; left:${s.left + s.width / 2}px; top:${s.top + s.height / 2}px;
      width:14px; height:14px; border-radius:50%; background:#16A34A; z-index:9600; pointer-events:none;
    `;
    document.body.appendChild(ghost);
    window.gsap.to(ghost, {
      left: t.left + t.width / 2,
      top: t.top + t.height / 2,
      scale: 0.5,
      opacity: 0.2,
      duration: 0.52,
      ease: 'power2.in',
      onComplete: () => ghost.remove(),
    });
  }

  function startAnnouncementLoop(messages) {
    const el = document.getElementById('announcement-text');
    if (!el || !Array.isArray(messages) || !messages.length) return;
    let idx = 0;
    el.textContent = messages[0];
    if (window._annTimer) clearInterval(window._annTimer);
    if (messages.length < 2) return;

    window._annTimer = setInterval(() => {
      idx = (idx + 1) % messages.length;
      if (reducedMotion || !window.gsap) {
        el.textContent = messages[idx];
        return;
      }
      window.gsap.to(el, {
        y: -18,
        opacity: 0,
        duration: 0.25,
        onComplete: () => {
          el.textContent = messages[idx];
          window.gsap.fromTo(el, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 });
        },
      });
    }, 4200);
  }

  return {
    initLoader,
    initCustomCursor,
    initLocomotiveAndScrollTrigger,
    refreshScroll,
    animateEntrance,
    flyToCart,
    startAnnouncementLoop,
  };
})();
