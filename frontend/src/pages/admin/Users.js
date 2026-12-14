
import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { notifySuccess, notifyError, confirmAction, showAlert } from '../../utils/notify';
import {
  UserPlus,
  SquarePen,
  Trash2,
  Shield,
  User,
  Plus,
  Save,
  X,
  Search
} from 'lucide-react';

const Users = () => {
  const [users, setUsers] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [editingRole, setEditingRole] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const currentLoggedInUserId = Number(localStorage.getItem('userId'));

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await api.get('/user');
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Gagal ambil data user:', err);
      notifyError('Gagal memuat daftar pengguna');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanUsername = username.trim();

    if (!isEditing && cleanUsername.toLowerCase() === 'super admin') {
      return showAlert(
        'Username Tidak Diizinkan',
        'Username Super Admin hanya digunakan oleh akun utama sistem.',
        'error'
      );
    }

    if (!cleanUsername) {
      return notifyError('Username wajib diisi');
    }

    if (isEditing && !editingRole) {
      return notifyError('Data role pengguna tidak ditemukan. Muat ulang halaman terlebih dahulu.');
    }

    if (!isEditing && !password.trim()) {
      return notifyError('Password wajib diisi untuk pengguna baru');
    }

    setSaving(true);

    try {
      if (isEditing) {
        const payload = {
          username: cleanUsername,
          role: editingRole
        };

        if (password.trim()) {
          payload.password = password;
        }

        await api.put(`/user/${editId}`, payload);
        notifySuccess('Data pengguna berhasil diperbarui');
      } else {
        await api.post('/user', {
          username: cleanUsername,
          password,
          role: 'kitchen'
        });

        notifySuccess('Staf kasir berhasil ditambahkan');
      }

      resetForm();
      await fetchUsers();
    } catch (err) {
      console.error('Gagal menyimpan pengguna:', err);
      notifyError(err.response?.data?.error || 'Gagal menyimpan pengguna');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (user) => {
    if (user.role === 'admin' && Number(user.id) !== currentLoggedInUserId) {
      return showAlert(
        'Akses Ditolak',
        'Akun Super Admin hanya dapat dikelola oleh pemilik akun tersebut.',
        'error'
      );
    }

    setUsername(user.username);
    setPassword('');
    setEditingRole(user.role || '');
    setIsEditing(true);
    setEditId(user.id);

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  const handleDelete = async (user) => {
    if (user.username === 'Super Admin' || user.role === 'admin') {
      return showAlert(
        'Akses Ditolak',
        'Akun administrator tidak boleh dihapus demi keamanan sistem!',
        'error'
      );
    }

    if (user.id === currentLoggedInUserId) {
      return showAlert(
        'Akses Ditolak',
        'Anda tidak bisa menghapus akun Anda sendiri.',
        'error'
      );
    }

    const isConfirmed = await confirmAction(
      'Hapus Pengguna?',
      `Yakin ingin menghapus pengguna "${user.username}"? Data tidak bisa dikembalikan.`
    );

    if (!isConfirmed) return;

    try {
      await api.delete(`/user/${user.id}`);
      notifySuccess('Pengguna berhasil dihapus');
      await fetchUsers();
    } catch (err) {
      console.error('Gagal menghapus pengguna:', err);
      notifyError(err.response?.data?.error || 'Gagal menghapus pengguna');
    }
  };

  const resetForm = () => {
    setUsername('');
    setPassword('');
    setEditingRole('');
    setIsEditing(false);
    setEditId(null);
  };

  const filteredUsers = users.filter(user =>
    String(user.username || '')
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div
      style={{
        backgroundColor: '#0a0a0a',
        color: '#f5f5f5',
        minHeight: '100vh',
        padding: '24px 28px 48px'
      }}
    >

      {/* Header */}
      <div className="mb-4">
        <h3
          style={{
            color: '#ffffff',
            fontWeight: '700',
            fontSize: '1.45rem',
            margin: '0 0 6px'
          }}
        >
          Kelola Pengguna
        </h3>
      </div>

      {/* Form Card */}
      <div
        style={{
          backgroundColor: '#141414',
          border: '1px solid #262626',
          borderRadius: '14px',
          padding: '24px',
          marginBottom: '28px',
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)'
        }}
      >

        {/* Form Heading */}
        <div
          className="d-flex align-items-center gap-2 mb-4 pb-3"
          style={{
            borderBottom: '1px solid #262626'
          }}
        >
          {isEditing ? (
            <SquarePen size={18} color="#ffffff" />
          ) : (
            <UserPlus size={18} color="#ffffff" />
          )}

          <h5
            style={{
              margin: 0,
              fontSize: '14.5px',
              fontWeight: '600',
              color: '#ffffff'
            }}
          >
            {isEditing ? 'Edit Pengguna' : 'Tambah Staf Kasir Baru'}
          </h5>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="row g-3 align-items-end">

            {/* Username */}
            <div className="col-12 col-md-5">
              <label style={labelStyle}>
                Username
              </label>

              <input
                type="text"
                placeholder="Masukkan username..."
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
                disabled={saving || (isEditing && editingRole === 'admin')}
                autoComplete="off"
                style={{
                  ...inputStyle,
                  opacity: isEditing && editingRole === 'admin' ? 0.6 : 1
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#ffffff';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = '#333333';
                }}
              />
            </div>

            {/* Password */}
            <div className="col-12 col-md-5">
              <label style={labelStyle}>
                Password
                {isEditing && (
                  <span
                    style={{
                      color: '#737373',
                      fontWeight: '400',
                      marginLeft: '6px'
                    }}
                  >
                    (Kosongkan jika tidak diubah)
                  </span>
                )}
              </label>

              <input
                type="password"
                placeholder={isEditing ? 'Password baru...' : 'Buat password...'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                disabled={saving}
                required={!isEditing}
                autoComplete="new-password"
                style={inputStyle}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#ffffff';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = '#333333';
                }}
              />
            </div>

            {/* Action Buttons */}
            <div className="col-12 col-md-2">
              <div className="d-flex gap-2">
                <button
                  type="submit"
                  disabled={saving || !username.trim() || (!isEditing && !password.trim())}
                  style={{
                    ...submitButtonStyle,
                    flex: 1,
                    opacity: saving || !username.trim() || (!isEditing && !password.trim())
                      ? 0.65
                      : 1,
                    cursor: saving ? 'not-allowed' : 'pointer'
                  }}
                  onMouseEnter={(e) => {
                    if (!saving) {
                      e.currentTarget.style.backgroundColor = '#e5e5e5';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#ffffff';
                  }}
                >
                  {isEditing ? (
                    <Save size={15} />
                  ) : (
                    <Plus size={16} strokeWidth={2.5} />
                  )}

                  <span>
                    {saving
                      ? 'Menyimpan...'
                      : isEditing
                        ? 'Simpan'
                        : 'Tambah'}
                  </span>
                </button>

                {isEditing && (
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={saving}
                    title="Batal edit"
                    aria-label="Batal edit"
                    style={{
                      backgroundColor: '#1f1f1f',
                      border: '1px solid #333333',
                      color: '#d4d4d4',
                      borderRadius: '8px',
                      width: '39px',
                      minWidth: '39px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

          </div>
        </form>
      </div>

      {/* User List Action Bar */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">

        <div
          style={searchContainerStyle}
          onFocusCapture={(e) => {
            e.currentTarget.style.borderColor = '#ffffff';
          }}
          onBlurCapture={(e) => {
            e.currentTarget.style.borderColor = '#2e2e2e';
          }}
        >
          <Search size={16} color="#737373" />

          <input
            type="text"
            placeholder="Cari username..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              backgroundColor: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f5f5f5',
              fontSize: '13px',
              width: '100%',
              minWidth: 0
            }}
          />

          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              style={{
                background: 'none',
                border: 'none',
                color: '#737373',
                cursor: 'pointer',
                padding: 0,
                display: 'flex'
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        <span
          style={{
            color: '#737373',
            fontSize: '12px',
            fontWeight: '500'
          }}
        >
          Menampilkan {filteredUsers.length} dari {users.length} pengguna
        </span>
      </div>

      {/* User Table */}
      <div
        style={{
          backgroundColor: '#141414',
          border: '1px solid #262626',
          borderRadius: '14px',
          overflow: 'hidden'
        }}
      >
        <div className="table-responsive" style={{ margin: 0 }}>
          <table
            style={{
              width: '100%',
              minWidth: '650px',
              borderCollapse: 'collapse',
              backgroundColor: '#141414',
              color: '#d4d4d4'
            }}
          >

            <thead>
              <tr style={{ borderBottom: '1px solid #262626' }}>
                <th style={thStyle({ width: '75px', textAlign: 'center' })}>
                  No
                </th>

                <th style={thStyle({})}>
                  Username
                </th>

                <th style={thStyle({ width: '200px', textAlign: 'center' })}>
                  Aksi
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="3" style={emptyStyle}>
                    <div
                      className="spinner-border spinner-border-sm me-2"
                      style={{ color: '#ffffff' }}
                      role="status"
                    />
                    Memuat daftar pengguna...
                  </td>
                </tr>
              ) : filteredUsers.length > 0 ? (
                filteredUsers.map((user, index) => {
                  const isAdmin = user.role === 'admin';
                  const isCurrentUser = user.id === currentLoggedInUserId;

                  return (
                    <tr
                      key={user.id}
                      style={{
                        borderBottom: '1px solid #242424'
                      }}
                      onMouseEnter={(e) => {
                        [...e.currentTarget.cells].forEach(cell => {
                          cell.style.backgroundColor = '#1c1c1c';
                        });
                      }}
                      onMouseLeave={(e) => {
                        [...e.currentTarget.cells].forEach(cell => {
                          cell.style.backgroundColor = '#141414';
                        });
                      }}
                    >

                      {/* Number */}
                      <td
                        style={tdStyle({
                          textAlign: 'center',
                          color: '#a3a3a3'
                        })}
                      >
                        {index + 1}
                      </td>

                      {/* Username */}
                      <td
                        style={tdStyle({
                          color: '#ffffff',
                          fontWeight: '600',
                          fontSize: '14px'
                        })}
                      >
                        <div className="d-flex align-items-center gap-2 flex-wrap">

                          {isAdmin ? (
                            <Shield
                              size={16}
                              color="#ffffff"
                            />
                          ) : (
                            <User
                              size={16}
                              color="#a3a3a3"
                            />
                          )}

                          <span>{user.username}</span>

                          {isAdmin && (
                            <span
                              style={{
                                backgroundColor: 'rgba(255,255,255,0.12)',
                                border: '1px solid rgba(255,255,255,0.35)',
                                color: '#ffffff',
                                fontSize: '10.5px',
                                fontWeight: '700',
                                padding: '2px 8px',
                                borderRadius: '9999px',
                                letterSpacing: '0.5px'
                              }}
                            >
                              UTAMA
                            </span>
                          )}

                          {isCurrentUser && (
                            <span
                              style={{
                                backgroundColor: '#262626',
                                border: '1px solid #404040',
                                color: '#d4d4d4',
                                fontSize: '10.5px',
                                fontWeight: '600',
                                padding: '2px 8px',
                                borderRadius: '9999px'
                              }}
                            >
                              Anda
                            </span>
                          )}

                        </div>
                      </td>

                      {/* Actions */}
                      <td style={tdStyle({ textAlign: 'center' })}>
                        <div className="d-flex align-items-center justify-content-center gap-2 flex-wrap">

                          <button
                            type="button"
                            onClick={() => handleEdit(user)}
                            style={editButtonStyle}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#ffffff';
                              e.currentTarget.style.color = '#0a0a0a';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'transparent';
                              e.currentTarget.style.color = '#e5e5e5';
                            }}
                          >
                            <SquarePen size={13} />
                            Edit
                          </button>

                          {!isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDelete(user)}
                              disabled={isCurrentUser}
                              style={{
                                ...deleteButtonStyle,
                                opacity: isCurrentUser ? 0.5 : 1,
                                cursor: isCurrentUser ? 'not-allowed' : 'pointer'
                              }}
                              onMouseEnter={(e) => {
                                if (!isCurrentUser) {
                                  e.currentTarget.style.backgroundColor = '#333333';
                                  e.currentTarget.style.color = '#ffffff';
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (!isCurrentUser) {
                                  e.currentTarget.style.backgroundColor = '#262626';
                                  e.currentTarget.style.color = '#d4d4d4';
                                }
                              }}
                            >
                              <Trash2 size={13} />
                              Hapus
                            </button>
                          )}

                        </div>
                      </td>

                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="3" style={emptyStyle}>
                    <div className="d-flex flex-column align-items-center gap-2">
                      <User
                        size={28}
                        color="#525252"
                        strokeWidth={1.5}
                      />

                      <span>
                        {searchQuery
                          ? `Pengguna "${searchQuery}" tidak ditemukan.`
                          : 'Belum ada data pengguna.'
                        }
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>
      </div>

    </div>
  );
};

const labelStyle = {
  display: 'block',
  fontSize: '12.5px',
  color: '#a3a3a3',
  fontWeight: '600',
  marginBottom: '7px'
};

const inputStyle = {
  backgroundColor: '#0f0f0f',
  border: '1px solid #333333',
  borderRadius: '8px',
  color: '#f5f5f5',
  fontSize: '13px',
  padding: '10px 14px',
  width: '100%',
  outline: 'none',
  transition: 'border-color 0.15s ease',
  boxSizing: 'border-box'
};

const submitButtonStyle = {
  backgroundColor: '#ffffff',
  color: '#0a0a0a',
  fontWeight: '600',
  fontSize: '12.5px',
  padding: '10px 12px',
  borderRadius: '8px',
  border: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.15s ease'
};

const searchContainerStyle = {
  backgroundColor: '#141414',
  border: '1px solid #2e2e2e',
  borderRadius: '8px',
  padding: '9px 13px',
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  width: '100%',
  maxWidth: '340px',
  transition: 'border-color 0.15s ease'
};

const thStyle = (extra = {}) => ({
  backgroundColor: '#141414',
  color: '#a3a3a3',
  fontSize: '13px',
  fontWeight: '600',
  padding: '16px 18px',
  textAlign: 'left',
  borderTop: 'none',
  borderLeft: 'none',
  borderRight: 'none',
  whiteSpace: 'nowrap',
  ...extra
});

const tdStyle = (extra = {}) => ({
  backgroundColor: '#141414',
  color: '#d4d4d4',
  fontSize: '13.5px',
  padding: '18px',
  verticalAlign: 'middle',
  borderTop: 'none',
  borderLeft: 'none',
  borderRight: 'none',
  transition: 'background-color 0.15s',
  ...extra
});

const editButtonStyle = {
  backgroundColor: 'transparent',
  color: '#e5e5e5',
  border: '1.5px solid #525252',
  borderRadius: '7px',
  padding: '5px 12px',
  fontSize: '12.5px',
  fontWeight: '600',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '5px',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
  whiteSpace: 'nowrap'
};

const deleteButtonStyle = {
  backgroundColor: '#262626',
  color: '#d4d4d4',
  border: '1px solid #404040',
  borderRadius: '7px',
  padding: '5px 12px',
  fontSize: '12.5px',
  fontWeight: '600',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '5px',
  cursor: 'pointer',
  transition: 'background-color 0.15s ease',
  whiteSpace: 'nowrap'
};

const emptyStyle = {
  textAlign: 'center',
  padding: '45px 20px',
  color: '#737373',
  fontSize: '13px',
  backgroundColor: '#141414'
};

export default Users;
