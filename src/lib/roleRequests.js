// Role activation policy and the single client entry point for requesting a role.
//
// Product rule: collector and aggregator roles are activated the moment they are
// requested; only a Formal Recycler waits for an administrator. The decision is
// made in the database (public.request_role()), which takes the applicant from
// auth.uid() and can only write the role that was requested. Nothing here grants
// a role by itself.

export const ROLE_APPROVAL_POLICY = Object.freeze({
  local_collector: 'automatic',
  aggregator: 'automatic',
  recycler: 'administrator',
});

// role_requests.requested_role -> profiles.active_role
export const REQUESTED_ROLE_TO_ACTIVE_ROLE = Object.freeze({
  local_collector: 'collector',
  aggregator: 'aggregator',
  recycler: 'recycler',
});

export const ROLE_REQUEST_MESSAGES = Object.freeze({
  unavailable:
    'Role changes are unavailable right now. An administrator needs to apply the latest database migration.',
  generic: 'Could not submit the request. Please try again.',
  alreadyActive: 'That role is already active on your account.',
  alreadyPending: 'A Recycler request from this account is already waiting for review.',
  noSession: 'Please sign in again to request a role.',
});

// Only this role is reviewed by an administrator.
export function requiresAdminApproval(requestedRole) {
  return ROLE_APPROVAL_POLICY[requestedRole] === 'administrator';
}

export function isRequestedRole(value) {
  return Object.prototype.hasOwnProperty.call(ROLE_APPROVAL_POLICY, value);
}

export function activeRoleFor(requestedRole) {
  return REQUESTED_ROLE_TO_ACTIVE_ROLE[requestedRole] || null;
}

export function dashboardPathForRole(role) {
  return role ? `/dashboard/${role}` : '/dashboard/consumer';
}

// The sentence shown after a successful submission, chosen by the role itself.
export function submissionMessage(status, label) {
  const role = label || 'requested';
  if (status === 'approved') {
    return `Your account has been created successfully. Your ${role} role is active — welcome to RaddiMart!`;
  }
  return 'Your registration request has been submitted successfully. Our team will review your details before activating your account.';
}

function messageOf(error) {
  return String(error?.message || '');
}

function classifyRequestError(error) {
  const code = String(error?.code || '');
  if (code === 'PGRST202' || /could not find the function/i.test(messageOf(error))) {
    return { status: 'error', message: ROLE_REQUEST_MESSAGES.unavailable };
  }
  if (/not authenticated/i.test(messageOf(error))) {
    return { status: 'error', message: ROLE_REQUEST_MESSAGES.noSession };
  }
  if (/already active/i.test(messageOf(error))) {
    return { status: 'error', message: ROLE_REQUEST_MESSAGES.alreadyActive };
  }
  if (/already waiting/i.test(messageOf(error))) {
    return { status: 'error', message: ROLE_REQUEST_MESSAGES.alreadyPending };
  }
  return { status: 'error', message: ROLE_REQUEST_MESSAGES.generic };
}

export async function submitRoleRequest(
  supabase,
  { requestedRole, label, applicantName, organizationName, phone, city, description } = {},
) {
  if (!supabase) {
    return { status: 'error', message: ROLE_REQUEST_MESSAGES.unavailable };
  }
  if (!isRequestedRole(requestedRole)) {
    return { status: 'error', message: 'Choose the role you are requesting.' };
  }

  const { data, error } = await supabase.rpc('request_role', {
    p_requested_role: requestedRole,
    p_applicant_name: applicantName || null,
    p_organization_name: organizationName || null,
    p_phone: phone || null,
    p_city_or_operating_area: city || null,
    p_description: description || null,
  });

  if (error) return classifyRequestError(error);

  const row = Array.isArray(data) ? data[0] : data;
  const status = row?.request_status === 'approved' ? 'approved' : 'pending';
  const role = row?.active_role || activeRoleFor(requestedRole);

  return {
    status,
    role,
    requestedRole,
    message: submissionMessage(status, label),
  };
}
