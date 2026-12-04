import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSupabaseClient: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('../src/lib/supabase.js', () => ({
  getSupabaseClient: () => mocks.getSupabaseClient(),
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('../src/components/DashboardNav.jsx', () => ({ default: () => null }));

import RoleRequestPage from '../src/components/RoleRequestPage.jsx';

function query(result) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    limit: () => builder,
    single: async () => result,
    maybeSingle: async () => result,
  };
  return builder;
}

function makeClient({ rpcResult, profile = { active_role: 'consumer', full_name: 'Asha Rao' } }) {
  return {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }),
    },
    from: (table) =>
      table === 'profiles'
        ? query({ data: profile, error: null })
        : query({ data: null, error: null }),
    rpc: async () => rpcResult,
  };
}

let container;
let root;

async function render() {
  await act(async () => {
    root.render(<RoleRequestPage />);
  });
}

function chooseRole(value) {
  const select = container.querySelector('#requested-role');
  select.value = value;
  return act(async () => {
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function submit() {
  const form = container.querySelector('form');
  return act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.navigate.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('RoleRequestPage', () => {
  it('does not promise administrator review for collector or aggregator', async () => {
    mocks.getSupabaseClient.mockReturnValue(makeClient({ rpcResult: { data: null, error: null } }));
    await render();

    const text = container.textContent;
    expect(text).toMatch(/available immediately/i);
    expect(text).not.toMatch(/reviews every request/i);
    expect(container.querySelector('#requested-role')).not.toBeNull();
  });

  it('confirms an immediately activated aggregator account', async () => {
    mocks.getSupabaseClient.mockReturnValue(makeClient({
      rpcResult: { data: [{ request_status: 'approved', active_role: 'aggregator' }], error: null },
    }));
    await render();
    await chooseRole('aggregator');
    await submit();

    expect(container.textContent).toMatch(/role activated/i);
    expect(container.textContent).toMatch(/role is active/i);
    expect(container.textContent).not.toMatch(/awaiting admin approval/i);
    expect(container.textContent).toMatch(/Open my aggregator dashboard/);
  });

  it('shows the review message for a recycler registration', async () => {
    mocks.getSupabaseClient.mockReturnValue(makeClient({
      rpcResult: { data: [{ request_status: 'pending', active_role: 'consumer' }], error: null },
    }));
    await render();
    await chooseRole('recycler');
    await submit();

    expect(container.textContent).toMatch(/request received/i);
    expect(container.textContent).toMatch(/review your details/i);
    expect(container.textContent).toMatch(/pending review/i);
  });

  it('surfaces a failed submission instead of a success message', async () => {
    mocks.getSupabaseClient.mockReturnValue(makeClient({
      rpcResult: { data: null, error: { message: 'boom' } },
    }));
    await render();
    await chooseRole('local_collector');
    await submit();

    expect(container.querySelector('[role="alert"]').textContent).toMatch(/could not submit/i);
    expect(container.textContent).not.toMatch(/role activated/i);
  });
});
