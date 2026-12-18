import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { confirmAction } from '../utils/notify';
import { User, LogOut } from 'lucide-react';
import { useKasirOrderNotifications } from './KasirOrderNotifications';
import api from '../utils/api';

const Navbar = ({ monochrome = false }) => {
  const navigate = useNavigate();
  const roleRaw = localStorage.getItem('role');
  const role = roleRaw === 'kitchen' ? 'kasir' : roleRaw;
  const isMono = monochrome || role === 'admin';
  const username = localStorage.getItem('username') || 'Super Admin';
  const { unreadOrderCount } = useKasirOrderNotifications();

  const handleLogout = async () => {
    const isConfirmed = await confirmAction(
      'Logout?',
      'Yakin ingin keluar dari sistem?'
    );

    if (isConfirmed) {
      try {
        if (role === 'kasir' || role === 'kitchen') {
          await api.delete('/notifications/push-subscriptions');
        }
      } catch (error) {
        console.warn('Registrasi push notification tidak dapat dihapus saat logout:', error);
      }
      localStorage.clear();
      navigate('/');
    }
  };

  const navLinkStyle = ({ isActive }) => ({
    color: isActive ? (isMono ? '#ffffff' : '#e5a83b') : (isMono ? '#a3a3a3' : '#9ca3af'),
    fontWeight: isActive ? '600' : '400',
    fontSize: '13.5px',
    padding: '8px 2px',
    marginRight: '22px',
    textDecoration: 'none',
    borderBottom: isActive ? `2px solid ${isMono ? '#ffffff' : '#e5a83b'}` : '2px solid transparent',
    borderRadius: 0,
    transition: 'color 0.15s ease',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px'
  });

  return (
    <nav
      className="navbar navbar-expand-lg navbar-dark px-3 px-md-4 py-2 sticky-top"
      style={{
        backgroundColor: isMono ? '#0a0a0a' : '#101116',
        borderBottom: isMono ? '1px solid #262626' : '1px solid #1f212a'
      }}
    >
      <div className="container-fluid px-0">

        
        <Link
          className="navbar-brand d-flex align-items-center text-decoration-none me-4"
          style={{ lineHeight: '1', minWidth: 0, marginRight: '28px' }}
          to="/"
          aria-label="Billion Coffee"
        >
          <img
            src="/images/bilion-coffee-logo.png"
            alt="Billion Coffee"
            style={{
              display: 'block',
              width: '150px',
              height: '58px',
              maxWidth: '100%',
              objectFit: 'contain',
              flexShrink: 0,
              background: 'transparent',
              border: 0,
              borderRadius: 0,
              boxShadow: 'none',
              mixBlendMode: 'normal'
            }}
          />
        </Link>

        <div className="collapse navbar-collapse show">

          
          <ul className="navbar-nav me-auto mb-0 d-flex flex-row flex-wrap align-items-center">

            {role === 'admin' && (
              <>
                <li className="nav-item">
                  <NavLink to="/admin/dashboard" style={navLinkStyle}>
                    Dashboard
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/revenue" style={navLinkStyle}>
                    Rincian Omzet
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/products" style={navLinkStyle}>
                    Manajemen Menu
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/categories" style={navLinkStyle}>
                    Kategori
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/discounts" style={navLinkStyle}>
                    Diskon
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/inventory" style={navLinkStyle}>
                    Inventori
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/qr-codes" style={navLinkStyle}>
                    QR Meja
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/google-review" style={navLinkStyle}>
                    Google Review
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/admin/users" style={navLinkStyle}>
                    Kelola User
                  </NavLink>
                </li>
              </>
            )}

            {(role === 'kasir' || role === 'kitchen') && (
              <>
                <li className="nav-item">
                  <NavLink to="/kasir/pos" style={navLinkStyle}>
                    Kasir (POS)
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/kasir/dashboard" style={navLinkStyle}>
                    <span>Dashboard Pesanan</span>
                    {unreadOrderCount > 0 && (
                      <span
                        aria-label={`${unreadOrderCount} pesanan belum dibaca`}
                        title={`${unreadOrderCount} pesanan belum dibaca`}
                        style={{
                          minWidth: '19px',
                          height: '19px',
                          padding: '0 5px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '999px',
                          background: isMono ? '#ffffff' : '#e53945',
                          color: isMono ? '#0a0a0a' : '#fff',
                          fontSize: '10px',
                          lineHeight: 1,
                          fontWeight: 800,
                          boxShadow: isMono ? '0 2px 8px rgba(255,255,255,0.22)' : '0 2px 8px rgba(229,57,69,.35)'
                        }}
                      >
                        {unreadOrderCount > 99 ? '99+' : unreadOrderCount}
                      </span>
                    )}
                  </NavLink>
                </li>

                <li className="nav-item">
                  <NavLink to="/kasir/history" style={navLinkStyle}>
                    Riwayat Pesanan
                  </NavLink>
                </li>
              </>
            )}

          </ul>

          
          <div className="d-flex align-items-center gap-2 ms-auto mt-2 mt-lg-0">

            
            <div
              style={{
                width: '36px',
                height: '36px',
                minWidth: '36px',
                borderRadius: '50%',
                backgroundColor: isMono ? '#1f1f1f' : '#1f212d',
                border: isMono ? '1px solid #333333' : '1px solid #2d303f',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: isMono ? '#a3a3a3' : '#9ca3af'
              }}
            >
              <User size={18} />
            </div>

            
            <div style={{ lineHeight: '1.3' }}>

              <div
                style={{
                  color: isMono ? '#f5f5f5' : '#cbd5e1',
                  fontSize: '12.5px',
                  fontWeight: '600'
                }}
              >
                Halo, {username}
              </div>

              <div
                className="d-flex align-items-center gap-2"
                style={{ marginTop: '3px' }}
              >
                <span
                  style={{
                    color: isMono ? '#a3a3a3' : '#9ca3af',
                    fontSize: '11.5px'
                  }}
                >
                  ({role})
                </span>

                
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                    backgroundColor: isMono ? '#262626' : '#7f1d1d',
                    color: isMono ? '#e5e5e5' : '#fecaca',
                    border: isMono ? '1px solid #404040' : '1px solid #991b1b',
                    borderRadius: '6px',
                    padding: '4px 9px',
                    fontSize: '10.5px',
                    fontWeight: '600',
                    lineHeight: '1.2',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    whiteSpace: 'nowrap'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = isMono ? '#ffffff' : '#991b1b';
                    e.currentTarget.style.color = isMono ? '#0a0a0a' : '#ffffff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = isMono ? '#262626' : '#7f1d1d';
                    e.currentTarget.style.color = isMono ? '#e5e5e5' : '#fecaca';
                  }}
                >
                  <LogOut size={12} strokeWidth={2.3} />
                  Logout
                </button>

              </div>
            </div>

          </div>

        </div>
      </div>
    </nav>
  );
};

export default Navbar;
