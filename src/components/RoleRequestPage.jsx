import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSupabaseClient } from '../lib/supabase';
import { REQUESTABLE_ROLES } from '../config/brand';
import {
  dashboardPathForRole,
  requiresAdminApproval,
  submitRoleRequest,
} from '../lib/roleRequests';
import DashboardNav from './DashboardNav';

const ROLE_STATUS_LABELS = {
  pending: 'Pending review',
  approved: 'Active',
  rejected: 'Not approved',
};

const ROLE_ACTIVATION_NOTES = {
  local_collector: 'Active immediately — no administrator review.',
  aggregator: 'Active immediately — no administrator review.',
  recycler: 'Reviewed by an administrator before the recycler account is activated.',
};

export default function RoleRequestPage() {
  const [selectedRole, setSelectedRole] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [role, setRole] = useState('consumer');
  const [existingRequest, setExistingRequest] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(getSupabaseClient()));
  const navigate = useNavigate();

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return undefined;
    let active = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (!session) {
        navigate('/signin', { replace: true });
        return;
      }
      const [{ data: profile }, { data: request }] = await Promise.all([
        supabase.from('profiles').select('active_role, full_name').eq('id', session.user.id).single(),
        supabase
          .from('role_requests')
          .select('requested_role, status, created_at')
          .eq('user_id', session.user.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (!active) return;
      if (profile) {
        setRole(profile.active_role || 'consumer');
        setApplicantName((current) => current || profile.full_name || '');
      }
      if (request) setExistingRequest(request);
      setChecking(false);
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleRequest = async (event) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError('Requests are unavailable because the application is not configured.');
      return;
    }
    if (!selectedRole) {
      setError('Choose the role you are requesting.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setError('Please sign in again to submit a request.');
        return;
      }
      if (existingRequest) {
        setError('You already have a role request waiting for review.');
        return;
      }
      const label =
        REQUESTABLE_ROLES.find((item) => item.value === selectedRole)?.label || selectedRole;
      const result = await submitRoleRequest(supabase, {
        requestedRole: selectedRole,
        label,
        applicantName,
        organizationName,
        phone,
        city,
        description,
      });

      if (result.status === 'error') {
        setError(result.message);
        return;
      }

      if (result.status === 'approved') {
        setRole(result.role || role);
        setOutcome({ status: 'approved', role: result.role, label, message: result.message });
      } else {
        setExistingRequest({ requested_role: selectedRole, status: 'pending' });
        setOutcome({ status: 'pending', label, message: result.message });
      }
    } catch {
      setError('Could not submit the request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const roleLabel =
    REQUESTABLE_ROLES.find((item) => item.value === existingRequest?.requested_role)?.label ||
    existingRequest?.requested_role ||
    '';

  const pendingNeedsReview = requiresAdminApproval(existingRequest?.requested_role);
  const selectedNote = selectedRole ? ROLE_ACTIVATION_NOTES[selectedRole] : '';

  return (
    <div className="dashboard-page" aria-label="Role request page">
      <header className="dashboard-header">
        <DashboardNav role={role} />
        <h1>Add a role to your account</h1>
        <p>
          Collector and aggregator roles are available immediately. Only a formal recycler account
          is reviewed by an administrator before it is activated.
        </p>
      </header>

      <main className="dashboard-main">
        {error && <p className="form-error" role="alert">{error}</p>}

        {outcome?.status === 'approved' ? (
          <section className="dashboard-section">
            <h2>Role activated</h2>
            <p className="hint" role="status">{outcome.message}</p>
            <div className="form-actions">
              <button
                className="btn btn-primary"
                onClick={() => navigate(dashboardPathForRole(outcome.role || role))}
              >
                Open my {outcome.role || role} dashboard
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => navigate('/profile')}
              >
                View my profile
              </button>
            </div>
          </section>
        ) : existingRequest ? (
          <section className="dashboard-section">
            <h2>{pendingNeedsReview ? 'Request received' : 'Request submitted'}</h2>
            <dl className="detail-list">
              <dt>Requested role</dt>
              <dd>{roleLabel}</dd>
              <dt>Status</dt>
              <dd>
                <span className={`status-pill status-${existingRequest.status}`}>
                  {ROLE_STATUS_LABELS[existingRequest.status] || existingRequest.status}
                </span>
              </dd>
            </dl>
            <p className="hint">
              {outcome?.message ||
                'Your registration request has been submitted successfully. Our team will review your details before activating your account.'}
            </p>
            <div className="form-actions">
              <button
                className="btn btn-secondary"
                onClick={() => navigate(dashboardPathForRole(role))}
              >
                Back to dashboard
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="dashboard-section">
              <h2>Roles you can request</h2>
              <dl className="role-facts">
                <div>
                  <dt>Local Kabadiwala / collector</dt>
                  <dd>Discover pickup requests, collect materials and record actual weights. Active immediately.</dd>
                </div>
                <div>
                  <dt>Aggregator</dt>
                  <dd>Receive collected lots, manage inventory and send offers to recyclers. Active immediately.</dd>
                </div>
                <div>
                  <dt>Recycler</dt>
                  <dd>Publish a facility profile, respond to offers and confirm received material. Reviewed by an administrator.</dd>
                </div>
              </dl>
            </section>

            <section className="dashboard-section">
              <h2>Your request</h2>
              {checking ? (
                <p className="page-loading">Checking for an existing request…</p>
              ) : (
                <form onSubmit={handleRequest} className="listing-form">
                  <div className="form-group">
                    <label htmlFor="requested-role">Role requested</label>
                    <select
                      id="requested-role"
                      value={selectedRole}
                      onChange={(event) => setSelectedRole(event.target.value)}
                      required
                    >
                      <option value="">Choose a role</option>
                      {REQUESTABLE_ROLES.map((item) => (
                        <option key={item.value} value={item.value}>{item.label}</option>
                      ))}
                    </select>
                    {selectedNote && <p className="field-note">{selectedNote}</p>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="applicant-name">Your name</label>
                    <input
                      id="applicant-name"
                      type="text"
                      value={applicantName}
                      onChange={(event) => setApplicantName(event.target.value)}
                      placeholder="Your full name"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="organization-name">Business or organisation (optional)</label>
                    <input
                      id="organization-name"
                      type="text"
                      value={organizationName}
                      onChange={(event) => setOrganizationName(event.target.value)}
                      placeholder="Business name"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="applicant-phone">Phone number (optional)</label>
                    <input
                      id="applicant-phone"
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="Your phone number"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="operating-area">City or operating area</label>
                    <input
                      id="operating-area"
                      type="text"
                      value={city}
                      onChange={(event) => setCity(event.target.value)}
                      placeholder="City or operating area"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="request-description">What work do you do? (optional)</label>
                    <textarea
                      id="request-description"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="A short description of your operation"
                      rows={3}
                    />
                  </div>
                  <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                      {loading
                        ? 'Submitting…'
                        : requiresAdminApproval(selectedRole)
                          ? 'Submit for review'
                          : 'Activate role'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => navigate(dashboardPathForRole(role))}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
