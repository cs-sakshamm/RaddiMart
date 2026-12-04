import { describe, expect, it } from 'vitest';
import {
  ROLE_REQUEST_MESSAGES,
  activeRoleFor,
  dashboardPathForRole,
  requiresAdminApproval,
  submissionMessage,
  submitRoleRequest,
} from '../src/lib/roleRequests.js';

function client(result) {
  return { rpc: async () => result };
}

describe('role activation policy', () => {
  it('treats only a recycler request as requiring administrator approval', () => {
    expect(requiresAdminApproval('local_collector')).toBe(false);
    expect(requiresAdminApproval('aggregator')).toBe(false);
    expect(requiresAdminApproval('recycler')).toBe(true);
  });

  it('maps requested roles to profile roles', () => {
    expect(activeRoleFor('local_collector')).toBe('collector');
    expect(activeRoleFor('aggregator')).toBe('aggregator');
    expect(activeRoleFor('recycler')).toBe('recycler');
    expect(activeRoleFor('nonsense')).toBe(null);
    expect(dashboardPathForRole('aggregator')).toBe('/dashboard/aggregator');
  });

  it('uses approval-free copy for an activated role and review copy for a pending one', () => {
    expect(submissionMessage('approved', 'Aggregator')).toContain('role is active');
    expect(submissionMessage('approved', 'Aggregator')).not.toMatch(/awaiting|wait/i);
    expect(submissionMessage('pending', 'Recycler')).toMatch(/will review your details/i);
  });
});

describe('submitRoleRequest', () => {
  it('reports an immediately activated collector account', async () => {
    const result = await submitRoleRequest(client({
      data: [{ request_status: 'approved', active_role: 'collector' }],
      error: null,
    }), { requestedRole: 'local_collector', label: 'Collector', applicantName: 'Asha' });

    expect(result.status).toBe('approved');
    expect(result.role).toBe('collector');
  });

  it('keeps a recycler request pending', async () => {
    const result = await submitRoleRequest(client({
      data: [{ request_status: 'pending', active_role: 'consumer' }],
      error: null,
    }), { requestedRole: 'recycler', label: 'Recycler' });

    expect(result.status).toBe('pending');
    expect(result.message).toMatch(/review your details/i);
  });

  it('reports a missing migration instead of pretending the request succeeded', async () => {
    const result = await submitRoleRequest(client({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.request_role' },
    }), { requestedRole: 'aggregator' });

    expect(result.status).toBe('error');
    expect(result.message).toBe(ROLE_REQUEST_MESSAGES.unavailable);
  });

  it('explains a role that is already active', async () => {
    const result = await submitRoleRequest(client({
      data: null,
      error: { message: 'This role is already active on your account' },
    }), { requestedRole: 'aggregator' });

    expect(result).toEqual({ status: 'error', message: ROLE_REQUEST_MESSAGES.alreadyActive });
  });

  it('explains a recycler request already waiting for review', async () => {
    const result = await submitRoleRequest(client({
      data: null,
      error: { message: 'A recycler request is already waiting for review' },
    }), { requestedRole: 'recycler' });

    expect(result.message).toBe(ROLE_REQUEST_MESSAGES.alreadyPending);
  });

  it('refuses to run without a client or a valid role', async () => {
    expect((await submitRoleRequest(null, { requestedRole: 'aggregator' })).message)
      .toBe(ROLE_REQUEST_MESSAGES.unavailable);
    expect((await submitRoleRequest(client({ data: null, error: null }), { requestedRole: 'admin' })).status)
      .toBe('error');
  });
});
