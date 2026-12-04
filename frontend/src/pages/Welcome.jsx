
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  ShoppingBag,
  Package,
  ChartNoAxesCombined,
  QrCode,
  Smartphone,
  LayoutDashboard,
  Users,
  Coffee,
  Check,
  Menu,
  X,
  Search
} from 'lucide-react';
import './Welcome.css';

const features = [
  {
    number: '01',
    icon: ShoppingBag,
    title: 'Self Order',
    category: 'CUSTOMER EXPERIENCE',
    description:
      'Pelanggan dapat melihat menu, memilih produk, dan melakukan pemesanan secara mandiri melalui smartphone.'
  },
  {
    number: '02',
    icon: Package,
    title: 'Inventory Management',
    category: 'STOCK MANAGEMENT',
    description:
      'Kelola bahan baku, stok, serta produk siap jual dalam satu sistem yang saling terintegrasi.'
  },
  {
    number: '03',
    icon: ChartNoAxesCombined,
    title: 'Business Dashboard',
    category: 'BUSINESS ANALYTICS',
    description:
      'Pantau transaksi dan perkembangan omzet melalui dashboard informasi yang tersusun secara ringkas.'
  },
  {
    number: '04',
    icon: QrCode,
    title: 'QR Table Ordering',
    category: 'SMART ORDERING',
    description:
      'Pelanggan dapat mengakses menu dan melakukan pemesanan melalui QR Code meja.'
  }
];


const teamMembers = [
  {
    id: 'mesi',
    number: '01',
    name: 'MESI ANANDA PUTRI',
    role: 'Backend',
    photoSpot: 4,
    avatarPosition: '73% 38%',
    portfolioUrl: 'https://www.linkedin.com/in/mesi-ananda-putri-2023-teknologiinformasi/'
  },
  {
    id: 'rizky',
    number: '02',
    name: 'RIZKY GUSTI AFIQ MAULANA',
    role: 'Backend',
    photoSpot: 2,
    avatarPosition: '33% 27%',
    portfolioUrl: 'https://www.linkedin.com/in/rizky-gusti-afiq-maulana-1772aa259/'
  },
  {
    id: 'regina',
    number: '03',
    name: 'REGINA RANA NABILA',
    role: 'Frontend',
    photoSpot: 5,
    avatarPosition: '90% 30%',
    portfolioUrl: 'https://www.linkedin.com/in/regina-rana-nabila-76b114289/'
  },
  {
    id: 'irsyad',
    number: '04',
    name: 'MUHAMMAD IRSYAD RAHMAD MAULANA',
    role: 'Frontend',
    photoSpot: 1,
    avatarPosition: '16% 30%',
    portfolioUrl: 'https://github.com/icad08'
  }
];

const Welcome = () => {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [activeNav, setActiveNav] = React.useState(() => {
    const section = window.location.hash.replace('#', '');
    return ['home', 'features', 'about', 'team'].includes(section) ? section : 'home';
  });
  const [activeMemberId, setActiveMemberId] = React.useState(null);

  React.useEffect(() => {
    const trackedSections = Array.from(
      document.querySelectorAll('[data-nav-section]')
    );
    if (!trackedSections.length) return undefined;

    let animationFrameId = null;

    const updateActiveSection = () => {
      if (animationFrameId !== null) return;

      animationFrameId = window.requestAnimationFrame(() => {
        animationFrameId = null;
        const navbarHeight = document.querySelector('.welcome-navbar')?.getBoundingClientRect().height || 76;
        const activationLine = navbarHeight + 28;
        let currentSection = 'home';

        trackedSections.forEach((section) => {
          if (section.getBoundingClientRect().top <= activationLine) {
            currentSection = section.getAttribute('data-nav-section') || currentSection;
          }
        });

        setActiveNav((previousSection) =>
          previousSection === currentSection ? previousSection : currentSection
        );
      });
    };

    window.addEventListener('scroll', updateActiveSection, { passive: true });
    window.addEventListener('resize', updateActiveSection);
    window.addEventListener('hashchange', updateActiveSection);
    updateActiveSection();

    return () => {
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('resize', updateActiveSection);
      window.removeEventListener('hashchange', updateActiveSection);
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, []);

  const handleMemberSelect = (member) => {
    setActiveMemberId(member.id);
  };

  const goToLogin = () => {
    setMenuOpen(false);
    navigate('/login');
  };

  const closeMenu = () => setMenuOpen(false);

  const handleSectionNav = (section) => {
    setActiveNav(section);
    closeMenu();
  };

  const handleBackToTop = (event) => {
    event.preventDefault();
    setActiveNav('home');
    closeMenu();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="welcome-page" id="home">


      <div className="welcome-background" aria-hidden="true">
        <div className="welcome-glow welcome-glow-one" />
        <div className="welcome-glow welcome-glow-two" />
        <div className="welcome-grid-pattern" />
      </div>


      <header className="welcome-navbar">
        <div className="welcome-container welcome-nav-inner">

          <a href="#home" className="welcome-brand" onClick={handleBackToTop}>
            <span className="welcome-brand-icon">
              <img src="/images/bilion-cafe-logo.png" alt="Logo Billion Cafe" />
            </span>

            <span className="welcome-brand-name">
              <strong>BILLION</strong>
              <small>CAFE SYSTEM</small>
            </span>
          </a>

          <nav className={`welcome-nav-links ${menuOpen ? 'is-open' : ''}`}>
            <a href="#home" className={activeNav === 'home' ? 'is-active' : ''} aria-current={activeNav === 'home' ? 'location' : undefined} onClick={handleBackToTop}>Beranda</a>
            <a href="#features" className={activeNav === 'features' ? 'is-active' : ''} aria-current={activeNav === 'features' ? 'location' : undefined} onClick={() => handleSectionNav('features')}>Fitur</a>
            <a href="#about" className={activeNav === 'about' ? 'is-active' : ''} aria-current={activeNav === 'about' ? 'location' : undefined} onClick={() => handleSectionNav('about')}>Tentang Project</a>
            <a href="#team" className={activeNav === 'team' ? 'is-active' : ''} aria-current={activeNav === 'team' ? 'location' : undefined} onClick={() => handleSectionNav('team')}>Tim Pengembang</a>

            <button
              type="button"
              className="welcome-mobile-login"
              onClick={goToLogin}
            >
              Masuk ke Sistem <ArrowRight size={16} />
            </button>
          </nav>

          <button
            type="button"
            className="welcome-login-button"
            onClick={goToLogin}
          >
            Masuk ke Sistem
            <ArrowUpRight size={16} />
          </button>

          <button
            type="button"
            className="welcome-menu-button"
            aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <main>


        <section className="welcome-hero" data-nav-section="home">
          <div className="welcome-container welcome-hero-layout">

            <div className="welcome-hero-copy">

              <h1>
                A Better Way
                <br />
                To Experience
                <br />
                <span>Billion Cafe.</span>
              </h1>

              <p className="welcome-hero-description">
                Pengalaman cafe yang lebih praktis melalui pemesanan mandiri
                dan pengelolaan operasional yang terintegrasi dalam satu
                platform digital.
              </p>

              <div className="welcome-hero-buttons">
                <button
                  type="button"
                  className="welcome-primary-button"
                  onClick={goToLogin}
                >
                  Masuk ke Sistem
                  <ArrowUpRight size={17} />
                </button>

                <a href="#features" className="welcome-outline-button" onClick={() => setActiveNav('features')}>
                  Jelajahi Fitur
                  <ArrowRight size={16} />
                </a>
              </div>

              <div className="welcome-hero-trust">
                <span className="welcome-trust-icon">
                  <Check size={17} />
                </span>

                <div>
                  <strong>Integrated Cafe Management</strong>
                  <small>Ordering · Inventory · Analytics</small>
                </div>
              </div>
            </div>


            <div className="welcome-hero-mockup">

              <div className="welcome-mockup-glow" />

              <div className="welcome-floating-card floating-dashboard">
                <span className="welcome-floating-icon">
                  <LayoutDashboard size={17} />
                </span>
                <div>
                  <strong>Smart Dashboard</strong>
                  <small>Manage your business</small>
                </div>
              </div>


              <div className="welcome-laptop">
                <div className="welcome-laptop-screen">

                  <div className="welcome-mockup-topbar">
                    <div className="welcome-mockup-brand">
                      <Coffee size={14} />
                      Billion Cafe
                    </div>
                    <div className="welcome-window-dots">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>

                  <div className="welcome-mockup-main">

                    <aside className="welcome-mockup-sidebar">
                      <div className="welcome-sidebar-logo">B.</div>
                      <span className="sidebar-selected"><LayoutDashboard size={14} /></span>
                      <span><ShoppingBag size={14} /></span>
                      <span><Package size={14} /></span>
                      <span><Users size={14} /></span>
                    </aside>

                    <div className="welcome-mockup-dashboard">

                      <div className="welcome-dashboard-heading">
                        <div>
                          <strong>Dashboard Overview</strong>
                          <small>Welcome back, Admin</small>
                        </div>
                        <span className="welcome-admin-avatar">A</span>
                      </div>

                      <div className="welcome-mockup-stats">
                        <div className="welcome-mockup-stat">
                          <span>Total Revenue</span>
                          <strong>Rp 25.000</strong>
                          <small>Today's revenue</small>
                        </div>

                        <div className="welcome-mockup-stat">
                          <span>Total Orders</span>
                          <strong>12</strong>
                          <small>Orders today</small>
                        </div>

                        <div className="welcome-mockup-stat">
                          <span>Menu Items</span>
                          <strong>24</strong>
                          <small>Available menu</small>
                        </div>
                      </div>

                      <div className="welcome-mockup-chart-card">
                        <div className="welcome-mockup-chart-heading">
                          <strong>Sales Overview</strong>
                          <span>This Week</span>
                        </div>

                        <svg
                          className="welcome-mockup-chart"
                          viewBox="0 0 500 130"
                          preserveAspectRatio="none"
                          role="img"
                          aria-label="Ilustrasi grafik penjualan"
                        >
                          <defs>
                            <linearGradient id="billionChartGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#d8a744" stopOpacity=".35" />
                              <stop offset="100%" stopColor="#d8a744" stopOpacity="0" />
                            </linearGradient>
                          </defs>

                          <path
                            d="M0 110 L75 90 L145 98 L220 52 L290 69 L365 28 L430 43 L500 9 L500 130 L0 130 Z"
                            fill="url(#billionChartGradient)"
                          />

                          <path
                            d="M0 110 L75 90 L145 98 L220 52 L290 69 L365 28 L430 43 L500 9"
                            fill="none"
                            stroke="#d8a744"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />

                          <circle cx="75" cy="90" r="4" fill="#f2d58a" />
                          <circle cx="220" cy="52" r="4" fill="#f2d58a" />
                          <circle cx="365" cy="28" r="4" fill="#f2d58a" />
                          <circle cx="500" cy="9" r="4" fill="#f2d58a" />
                        </svg>

                        <div className="welcome-chart-labels">
                          <span>Mon</span>
                          <span>Tue</span>
                          <span>Wed</span>
                          <span>Thu</span>
                          <span>Fri</span>
                          <span>Sat</span>
                          <span>Sun</span>
                        </div>
                      </div>

                      <div className="welcome-mockup-orders">
                        <div className="welcome-mockup-orders-heading">
                          <strong>Recent Orders</strong>
                          <span>View all</span>
                        </div>

                        <div className="welcome-mockup-order">
                          <span className="welcome-product-dot" />
                          <span>Americano</span>
                          <small>Completed</small>
                          <strong>Rp 25.000</strong>
                        </div>

                        <div className="welcome-mockup-order">
                          <span className="welcome-product-dot product-dot-two" />
                          <span>Signature Coffee</span>
                          <small>Processing</small>
                          <strong>Rp 32.000</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="welcome-laptop-base" />
              </div>


              <div className="welcome-phone">
                <div className="welcome-phone-notch" />

                <div className="welcome-phone-screen">
                  <div className="welcome-phone-brand">
                    <Coffee size={14} />
                    <strong>Billion Cafe</strong>
                  </div>

                  <div className="welcome-phone-greeting">
                    <small>GOOD DAY!</small>
                    <strong>Find your coffee.</strong>
                  </div>

                  <div className="welcome-phone-search">
                    <Search size={11} />
                    <span>Search your favorite menu</span>
                  </div>

                  <div className="welcome-phone-categories">
                    <span className="phone-category-active">Semua</span>
                    <span>Makanan</span>
                    <span>Minuman</span>
                  </div>

                  <div className="welcome-phone-product">
                    <div className="welcome-phone-product-image">
                      <Coffee size={23} />
                    </div>
                    <div>
                      <strong>Americano</strong>
                      <small>Rp 25.000</small>
                    </div>
                    <span>+</span>
                  </div>

                  <div className="welcome-phone-product">
                    <div className="welcome-phone-product-image second-product">
                      <Coffee size={23} />
                    </div>
                    <div>
                      <strong>Signature Coffee</strong>
                      <small>Rp 32.000</small>
                    </div>
                    <span>+</span>
                  </div>

                  <div className="welcome-phone-cart">
                    <span>1 Item</span>
                    <strong>Rp 25.000</strong>
                  </div>
                </div>

                <div className="welcome-phone-home" />
              </div>

              <div className="welcome-floating-card floating-order">
                <span className="welcome-floating-icon">
                  <QrCode size={17} />
                </span>
                <div>
                  <strong>Scan & Order</strong>
                  <small>Easy customer experience</small>
                </div>
              </div>

            </div>
          </div>

          <div className="welcome-container welcome-hero-caption">
            <span>DESIGNED FOR BETTER SERVICE</span>
            <i />
            <span>POWERED BY SARIMI CAPSTONR</span>
          </div>
        </section>


        <section className="welcome-about">
          <div className="welcome-container welcome-about-grid">

            <div>
              <div className="welcome-section-label">ABOUT THE PROJECT</div>

              <h2>
                More than just
                <br />
                <span>a cafe website.</span>
              </h2>
            </div>

            <div className="welcome-about-description">
              <p>
                Billion Cafe merupakan sistem informasi manajemen cafe
                yang dikembangkan untuk mendukung proses operasional
                cafe melalui teknologi berbasis web.
              </p>

              <p>
                Sistem ini mengintegrasikan pemesanan mandiri pelanggan
                dengan pengelolaan menu, inventaris, transaksi, serta
                pemantauan aktivitas bisnis dalam satu platform.
              </p>

              <a href="#features" className="welcome-text-link">
                Kenali fitur kami <ArrowRight size={16} />
              </a>
            </div>

          </div>
        </section>


        <section className="welcome-features" id="features" data-nav-section="features">
          <div className="welcome-container">

            <div className="welcome-section-heading">
              <div className="welcome-section-label">WHAT WE OFFER</div>

              <h2>
                Everything you need.
                <br />
                <span>One integrated system.</span>
              </h2>

              <p>
                Dirancang untuk membantu proses pemesanan dan
                pengelolaan cafe menjadi lebih praktis.
              </p>
            </div>

            <div className="welcome-feature-grid">
              {features.map((feature) => {
                const Icon = feature.icon;

                return (
                  <article className="welcome-feature-card" key={feature.number}>
                    <div className="welcome-feature-top">
                      <span>{feature.number}</span>
                      <div className="welcome-feature-icon">
                        <Icon size={23} strokeWidth={1.6} />
                      </div>
                    </div>

                    <small>{feature.category}</small>

                    <h3>{feature.title}</h3>

                    <p>{feature.description}</p>

                    <ArrowUpRight className="welcome-feature-arrow" size={18} />
                  </article>
                );
              })}
            </div>

          </div>
        </section>


        <section className="welcome-process" id="about" data-nav-section="about">
          <div className="welcome-container">

            <div className="welcome-section-heading">
              <div className="welcome-section-label">HOW IT WORKS</div>

              <h2>
                Simple process.
                <br />
                <span>Better experience.</span>
              </h2>

              <p>
                Alur pemesanan digital yang mudah digunakan oleh pelanggan.
              </p>
            </div>

            <div className="welcome-process-grid">
              <article className="welcome-process-item">
                <div className="welcome-process-icon">
                  <QrCode size={27} />
                </div>
                <small>STEP 01</small>
                <h3>Scan QR Code</h3>
                <p>Pelanggan memindai QR Code yang tersedia di meja cafe.</p>
              </article>

              <div className="welcome-process-connector">
                <ArrowRight size={20} />
              </div>

              <article className="welcome-process-item">
                <div className="welcome-process-icon">
                  <Smartphone size={27} />
                </div>
                <small>STEP 02</small>
                <h3>Choose & Order</h3>
                <p>Pelanggan memilih menu dan menambahkan pesanan melalui smartphone.</p>
              </article>

              <div className="welcome-process-connector">
                <ArrowRight size={20} />
              </div>

              <article className="welcome-process-item">
                <div className="welcome-process-icon">
                  <Check size={27} />
                </div>
                <small>STEP 03</small>
                <h3>Enjoy Your Order</h3>
                <p>Pesanan diproses dan disajikan sesuai metode pelayanan.</p>
              </article>
            </div>
          </div>
        </section>


        <section className="welcome-university">
          <div className="welcome-container">
            <div className="welcome-university-card">

              <div className="welcome-university-logos">
                <div className="welcome-university-logo">
                  <img
                    src="/images/logo-umy.png"
                    alt="Logo Universitas Muhammadiyah Yogyakarta"
                  />
                </div>

                <span className="welcome-university-divider" />

                <div className="welcome-university-logo">
                  <img
                    src="/images/logo-ti-umy.png"
                    alt="Logo Teknologi Informasi UMY"
                  />
                </div>
              </div>

              <div className="welcome-university-copy">
                <small>ACADEMIC PROJECT</small>

                <h2>
                  Developed with knowledge.
                  <br />
                  <span>Driven by innovation.</span>
                </h2>

                <p>
                  Bagian dari Capstone Project Program Studi
                  Teknologi Informasi, Universitas Muhammadiyah Yogyakarta.
                </p>
              </div>

            </div>
          </div>
        </section>


        <section className="welcome-team" id="team" data-nav-section="team">
          <div className="welcome-container">
            <div className="welcome-team-grid">

              <div className="welcome-team-copy">
                <div className="welcome-section-label">MEET OUR TEAM</div>

                <h2>
                  Built together.
                  <br />
                  <span>Made with purpose.</span>
                </h2>

                <p>
                  Di balik Billion Cafe terdapat empat anggota tim pengembang
                  yang bekerja melalui kolaborasi, kreativitas, dan penerapan
                  teknologi untuk menghadirkan solusi digital yang bermanfaat.
                </p>

                <div className="welcome-team-caption">
                  <Users size={18} />
                  4 Members · Development Team
                </div>

                <div className="welcome-team-detail">
                  <span className="welcome-team-detail-line" />
                  <span>
                    TEKNOLOGI INFORMASI
                    <br />
                    UNIVERSITAS MUHAMMADIYAH YOGYAKARTA
                  </span>
                </div>
              </div>

              <div className="welcome-team-photo-wrap">
                <div className="welcome-team-photo">
                  <img
                    src="/images/team-kami.jpg"
                    alt="Foto bersama Tim Pengembang Billion Cafe"
                  />
                </div>

                <div className="welcome-team-photo-label">
                  <small>CAPSTONE PROJECT 2026</small>
                  <strong>Technology · Collaboration · Innovation</strong>
                </div>
              </div>

            </div>

            <div className="welcome-roster-heading">
              <div>
                <div className="welcome-section-label">
                  THE PEOPLE BEHIND THE PROJECT
                </div>
                <h3>
                  Meet the <span>Developers.</span>
                </h3>
                <p>
                  Pilih kartu anggota untuk mengenal tim pengembang dan membuka
                  portfolio masing-masing.
                </p>
              </div>

              <div className="welcome-roster-count">
                <strong>04</strong>
                <span>TEAM MEMBERS</span>
              </div>
            </div>

            <div className="welcome-team-roster">
              {teamMembers.map((member) => (
                <article
                  key={member.id}
                  className={`welcome-member-card ${
                    activeMemberId === member.id ? 'is-active' : ''
                  }`}
                  onClick={() => handleMemberSelect(member)}
                >
                  <div className="welcome-member-card-top">
                    <span className="welcome-member-number">
                      {member.number}
                    </span>
                    <span className="welcome-member-status">
                      DEVELOPMENT TEAM
                    </span>
                  </div>

                  <div className="welcome-member-profile">
                    <button
                      type="button"
                      className="welcome-member-avatar-button"
                      onClick={() => handleMemberSelect(member)}
                      aria-label={`Pilih foto ${member.name}`}
                    >
                      <span
                        className="welcome-member-avatar"
                        style={{
                          backgroundImage: "url('/images/team-kami.jpg')",
                          backgroundSize: '500% auto',
                          backgroundPosition: member.avatarPosition
                        }}
                      />
                    </button>

                    <div className="welcome-member-info">
                      <span>{member.role}</span>
                      <a
                        className="welcome-member-name"
                        href={member.portfolioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleMemberSelect(member)}
                      >
                        {member.name}
                        <ArrowUpRight size={14} />
                      </a>
                    </div>
                  </div>

                  <a
                    href={member.portfolioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="welcome-member-portfolio"
                    onClick={() => handleMemberSelect(member)}
                  >
                    <span>Lihat Portfolio</span>
                    <ArrowUpRight size={15} />
                  </a>
                </article>
              ))}
            </div>

            <div className="welcome-team-footer">
              <span className="welcome-team-footer-line" />
              <span>ONE TEAM · ONE VISION · ONE CREATION</span>
              <span className="welcome-team-footer-line" />
            </div>
          </div>
        </section>


        <section className="welcome-cta">
          <div className="welcome-container">
            <div className="welcome-cta-card">

              <div className="welcome-section-label">READY TO EXPLORE?</div>

              <h2>
                Welcome to
                <br />
                <span>Billion Cafe.</span>
              </h2>

              <p>
                Masuk dan jelajahi sistem manajemen cafe yang terintegrasi.
              </p>

              <button
                type="button"
                className="welcome-primary-button"
                onClick={goToLogin}
              >
                Masuk ke Sistem
                <ArrowUpRight size={17} />
              </button>

            </div>
          </div>
        </section>

      </main>


      <footer className="welcome-footer">
        <div className="welcome-container">

          <div className="welcome-footer-main">
            <a href="#home" className="welcome-brand" onClick={handleBackToTop}>
              <span className="welcome-brand-icon">
                <img src="/images/bilion-cafe-logo.png" alt="Logo Billion Cafe" />
              </span>

              <span className="welcome-brand-name">
                <strong>BILLION</strong>
                <small>CAFE SYSTEM</small>
              </span>
            </a>

            <p>
              A digital platform for smarter cafe management
              and better customer experiences.
            </p>
          </div>

          <div className="welcome-footer-bottom">
            <span>© 2026 Billion Cafe. All rights reserved.</span>
            <span>Capstone Project · Teknologi Informasi UMY</span>
          </div>

        </div>
      </footer>

    </div>
  );
};

export default Welcome;
