import { BrandMark } from './components/BrandMark';
import { AUTH_STATUS, useAuth } from './lib/authState.js';
import { getSupabaseClient } from './lib/supabase.js';
import { fetchActiveRole } from './lib/authApi.js';
import Popup from './components/Popup.jsx';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';

/* Hallmark · shape: Ledger Chain · genre: modern-minimal · theme: Grove · job: join · nav: masthead · footer: mast · v2.0.0 */

import './styles/tokens.css';
import './styles/base.css';
import './styles/editorial.css';

import SignInPage from './components/SignInPage.jsx';
import SignUpPage from './components/SignUpPage.jsx';
import ForgotPasswordPage from './components/ForgotPasswordPage.jsx';
import ResetPasswordPage from './components/ResetPasswordPage.jsx';
import RoleRequestPage from './components/RoleRequestPage.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import DashboardConsumer from './components/DashboardConsumer.jsx';
import DashboardCollector from './components/DashboardCollector.jsx';
import DashboardAggregator from './components/DashboardAggregator.jsx';
import DashboardRecycler from './components/DashboardRecycler.jsx';
import ProfilePage from './components/ProfilePage.jsx';
import DashboardCreateListing from './components/DashboardCreateListing.jsx';
import ListingDetails from './components/ListingDetails.jsx';
import CollectorMarketplace from './components/CollectorMarketplace.jsx';
import CollectorPickups from './components/CollectorPickups.jsx';
import AggregatorInventory from './components/AggregatorInventory.jsx';
import AggregatorLotDetails from './components/AggregatorLotDetails.jsx';
import AggregatorOffers from './components/AggregatorOffers.jsx';
import AggregatorOfferDetails from './components/AggregatorOfferDetails.jsx';
import RecyclerFacility from './components/RecyclerFacility.jsx';
import RecyclerOffers from './components/RecyclerOffers.jsx';
import RecyclerOfferDetails from './components/RecyclerOfferDetails.jsx';
import VerifyHandover from './components/VerifyHandover.jsx';
import { MATERIAL_CARDS } from './lib/materials.js';

const NAV_LINKS = [
  { key: 'how-works', label: 'How it works', href: '/#how-works' },
  { key: 'materials', label: 'Materials', href: '/#materials' },
  { key: 'stakeholders', label: 'Roles', href: '/#stakeholders' },
  { key: 'handover', label: 'Records', href: '/#handover' },
  { key: 'contact', label: 'Contact', href: '/#contact' },
];

// The four participants, in the order material actually moves through the chain.
const CHAIN = [
  { step: '01', name: 'Listing', note: 'A household lists material with an estimated weight.' },
  { step: '02', name: 'Collection', note: 'A local collector accepts and records the weight.' },
  { step: '03', name: 'Aggregation', note: 'The lot enters an aggregator inventory.' },
  { step: '04', name: 'Recovery', note: 'A recycler receives it and confirms handover.' },
];

const STAKEHOLDERS = [
  {
    name: 'Consumer',
    detail: 'List scrap with an estimated weight, see an indicative price and request a pickup.',
    gain: 'A clear record of what was collected and when.',
  },
  {
    name: 'Local Kabadiwala',
    detail: 'Discover pickup requests in the area, accept the ones you can cover and record the actual weight on site.',
    gain: 'Digital pickups and a recorded collection history.',
  },
  {
    name: 'Aggregator',
    detail: 'Receive collected lots, see the weight and condition of each lot, and send one offer at a time to a recycler.',
    gain: 'An inventory built from documented collections.',
  },
  {
    name: 'Recycler',
    detail: 'Review material offers addressed to your facility, confirm the handover and record the final received weight.',
    gain: 'Traceable inbound material and payment status.',
  },
];

const FLOW_STEPS = [
  'Consumer lists scrap with an estimated weight and pickup details.',
  'A local collector accepts the pickup.',
  'The collector records the actual collected weight.',
  "The collected lot enters an aggregator's inventory.",
  'The aggregator sends the lot to a recycler as an offer.',
  'The recycler accepts or declines the offer.',
  'Handover is confirmed, with the received weight and payment status recorded.',
];

const FACTS = [
  {
    title: 'Indicative pricing',
    note: 'A rate per kilogram appears while you list. It is a guide, not a guaranteed payment.',
  },
  {
    title: 'Weights kept apart',
    note: 'The estimate, the collected weight and the received weight are separate fields.',
  },
  {
    title: 'A handover record',
    note: 'Each completed handover has a read-only page you can open from its QR code.',
  },
];

function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  return (
    <nav className="nav" aria-label="Main navigation">
      <a className="nav-brand-link" href="/#home" aria-label="RADDIMART home">
        <BrandMark className="nav-brand" />
      </a>
      <div id="site-menu" className={`nav-menu${menuOpen ? ' is-open' : ''}`}>
        <ul className="nav-links">
          {NAV_LINKS.map((link) => (
            <li key={link.key} className="nav-link">
              <a href={link.href} onClick={() => setMenuOpen(false)}>{link.label}</a>
            </li>
          ))}
        </ul>
        <a className="nav-menu-cta" href="/signup" onClick={() => setMenuOpen(false)}>
          Get started
        </a>
      </div>
      <div className="nav-actions">
        <a className="nav-signin" href="/signin">Sign in</a>
        <a className="btn btn-primary btn-small" href="/signup">Get started</a>
      </div>
      <button
        type="button"
        className="nav-toggle"
        aria-expanded={menuOpen}
        aria-controls="site-menu"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? 'Close menu' : 'Menu'}
      </button>
    </nav>
  );
}

function Hero() {
  return (
    <section className="hero" id="home" aria-label="Hero section">
      <img
        className="hero-media"
        src="/images/hero-recovery.jpg"
        alt="A worker in a hi-vis vest carrying recyclable material past stacked cardboard bales and sorted metal at a material recovery yard"
        width="1392"
        height="752"
        decoding="async"
      />
      <span className="hero-scrim" aria-hidden="true" />
      <div className="hero-content container">
        <div className="hero-copy">
          <h1 className="hero-headline">Scrap collection that leaves a record</h1>
          <p className="hero-subhead">
            Give your scrap a second life. One marketplace linking households, local collectors,
            aggregators and recyclers, from the first listing to the confirmed handover.
          </p>
          <div className="hero-ctas">
            <a href="/signup" className="btn btn-primary">Start with a listing</a>
            <a href="#how-works" className="btn btn-quiet">See how it works</a>
          </div>
        </div>
        <ol className="hero-chain" aria-label="The material chain">
          {CHAIN.map((item) => (
            <li key={item.step}>
              <span aria-hidden="true">{item.step}</span>
              <strong>{item.name}</strong>
              <p>{item.note}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function IntroSection() {
  return (
    <section className="solution-section" id="solution" aria-label="What Raddimart is">
      <div className="container">
        <div className="intro-layout">
          <h2 className="intro-heading">One chain, four roles, a record at every handover.</h2>
          <div className="intro-body">
            <p className="lead">
              Raddimart is a web marketplace for recyclable scrap. A household lists material, a
              local collector accepts the pickup, an aggregator holds the lot, and a recycler
              receives it as an offer.
            </p>
            <p>
              Prices shown at listing are indicative. The final value is agreed after weighing and
              inspection, and the estimate, collected weight and received weight stay separate
              fields so each stage can be traced to its source.
            </p>
            <p>
              Every accepted offer ends in a recorded handover with a read-only verification page
              and a payment status you can check.
            </p>
          </div>
        </div>
        <div className="fact-row">
          {FACTS.map((fact) => (
            <div className="fact" key={fact.title}>
              <h3>{fact.title}</h3>
              <p>{fact.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function MaterialsSection() {
  return (
    <section className="materials-section" id="materials" aria-label="Materials section">
      <div className="container">
        <div className="materials-head">
          <h2 className="section-heading">Materials in the chain</h2>
          <p className="materials-intro">
            Each category carries its own subcategories, condition and handling. Collectors see
            exactly what is being offered before they accept a pickup.
          </p>
        </div>
        <div className="material-grid">
          {MATERIAL_CARDS.map((material) => (
            <article className="material-card" key={material.name}>
              <img
                src={material.src}
                alt={material.alt}
                width="1184"
                height="1480"
                loading="lazy"
                decoding="async"
              />
              <div className="material-copy">
                <h3>{material.name}</h3>
                <p>{material.note}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function StakeholderSection() {
  return (
    <section className="stakeholder-section" id="stakeholders" aria-label="Stakeholder section">
      <div className="container">
        <h2 className="section-heading">Four roles, one chain</h2>
        <p className="section-lead">
          Each role sees the part of the journey it is responsible for. The database enforces who
          can read and change what.
        </p>
        <ol className="stakeholder-list">
          {STAKEHOLDERS.map((role, index) => (
            <li key={role.name} className="stakeholder-row">
              <span className="stakeholder-number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3>{role.name}</h3>
              <p>{role.detail}</p>
              <p className="stakeholder-gain">{role.gain}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  return (
    <section className="how-works-section" id="how-works" aria-label="How it works section">
      <div className="container how-works-layout">
        <div className="how-works-intro">
          <h2 className="section-heading">From doorstep to recycler</h2>
          <p>
            A single chain from the household to the recycler, with a record kept at each handover.
          </p>
          <div className="form-actions">
            <a href="/signup" className="btn btn-primary">Create an account</a>
            <a href="#stakeholders" className="btn btn-quiet">See the roles</a>
          </div>
        </div>
        <ol className="flow-list">
          {FLOW_STEPS.map((label, index) => (
            <li key={label} className="flow-item">
              <span className="step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <p>{label}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function HandoverSection() {
  return (
    <section className="handover-section" id="handover" aria-label="Handover records section">
      <div className="container handover-layout">
        <figure className="handover-media">
          <img
            src="/images/sorting-facility.jpg"
            alt="A worker sorting cardboard bales and collected plastic bottles inside a material recovery facility"
            width="1248"
            height="832"
            loading="lazy"
            decoding="async"
          />
        </figure>
        <div className="handover-copy">
          <h2>A handover you can open and check</h2>
          <p>
            When a lot changes hands, Raddimart records what moved and who confirmed it. The
            verification page is read-only: it shows the transaction record, not a certificate.
          </p>
          <ul className="handover-list">
            <li>
              <strong>The record</strong>
              <span>Lot code, material, weights and the parties involved.</span>
            </li>
            <li>
              <strong>The QR code</strong>
              <span>A link that opens the same record without signing in.</span>
            </li>
            <li>
              <strong>The payment status</strong>
              <span>Pending or paid, kept with the handover it belongs to.</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function CTASection() {
  return (
    <section className="cta-section" id="cta" aria-label="Call to action section">
      <div className="container cta-layout">
        <div className="cta-content">
          <h2>Start with one listing.</h2>
          <p>
            Create an account as a household, or request a collector, aggregator or recycler role
            once you are in.
          </p>
          <div className="cta-buttons">
            <a href="/signup" className="btn btn-primary">Create an account</a>
            <a href="/signin" className="btn btn-secondary">Sign in</a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer" id="contact" aria-label="Page footer">
      <div className="container footer-grid">
        <div className="footer-brand-block">
          <BrandMark className="footer-logo" alt="RADDIMART" />
          <span className="footer-tagline">
            Connecting every scrap collector to a greener tomorrow
          </span>
          <p className="footer-desc">
            A digital marketplace connecting consumers, local Kabadiwalas, aggregators and
            recyclers for a more transparent recycling chain.
          </p>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <div className="footer-col">
            <h3>Platform</h3>
            <a href="#how-works">How it works</a>
            <a href="#materials">Materials</a>
            <a href="#handover">Records</a>
            <a href="#stakeholders">Roles</a>
          </div>
          <div className="footer-col">
            <h3>Join as</h3>
            <a href="/signup">Consumer</a>
            <a href="/signup">Local Kabadiwala</a>
            <a href="/signup">Aggregator</a>
            <a href="/signup">Recycler</a>
          </div>
          <div className="footer-col">
            <h3>Account</h3>
            <a href="/signin">Sign in</a>
            <a href="/signup">Create an account</a>
            <a href="/forgot-password">Reset password</a>
          </div>
        </nav>
      </div>
      <div className="container footer-base">
        <p className="footer-copyright">
          © {new Date().getFullYear()} RADDIMART. All rights reserved.
        </p>
        <p className="footer-note">Built for a traceable recycling chain.</p>
      </div>
    </footer>
  );
}

function Landing() {
  return (
    <div className="app-shell">
      <Nav />
      <main className="app-main">
        <Popup />
        <Hero />
        <IntroSection />
        <MaterialsSection />
        <StakeholderSection />
        <HowItWorksSection />
        <HandoverSection />
        <CTASection />
        <Footer />
      </main>
    </div>
  );
}

function SignOut() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const finish = () => {
      if (active) navigate('/signin', { replace: true });
    };

    (async () => {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      try {
        const { error } = await supabase.auth.signOut();
        // A revoked, expired or unreachable server session must still clear the
        // local one, otherwise the browser keeps a token that can never be used.
        if (error) await supabase.auth.signOut({ scope: 'local' });
      } catch {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }
    })()
      .catch(() => {})
      .finally(finish);

    return () => {
      active = false;
    };
  }, [navigate]);

  return null;
}

export default function App() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { status, user } = useAuth();
  const userId = user?.id;

  // Send authenticated visitors from the landing page to their dashboard.
  // Never hijack the password-recovery screen or the auth pages themselves.
  // The session comes from the shared auth state, so this runs once per signed
  // in visitor instead of a second independent getSession() call.
  useEffect(() => {
    if (pathname !== '/' || status !== AUTH_STATUS.authenticated || !userId) return undefined;
    let active = true;
    fetchActiveRole(getSupabaseClient(), userId).then(({ role }) => {
      if (active && role) navigate(`/dashboard/${role}`, { replace: true });
    });
    return () => {
      active = false;
    };
  }, [pathname, status, userId, navigate]);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signin" element={<SignInPage />} />
      <Route path="/signup" element={<SignUpPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/signout" element={<SignOut />} />
      <Route path="/role-request" element={<ProtectedRoute><RoleRequestPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/dashboard/consumer" element={<ProtectedRoute><DashboardConsumer /></ProtectedRoute>} />
      <Route path="/dashboard/collector" element={<ProtectedRoute><DashboardCollector /></ProtectedRoute>} />
      <Route path="/dashboard/aggregator" element={<ProtectedRoute><DashboardAggregator /></ProtectedRoute>} />
      <Route path="/dashboard/recycler" element={<ProtectedRoute><DashboardRecycler /></ProtectedRoute>} />
      <Route path="/dashboard/create-listing" element={<ProtectedRoute><DashboardCreateListing /></ProtectedRoute>} />
      <Route path="/listing/:id" element={<ProtectedRoute><ListingDetails /></ProtectedRoute>} />
      <Route path="/collector/marketplace" element={<ProtectedRoute><CollectorMarketplace /></ProtectedRoute>} />
      <Route path="/collector/pickups" element={<ProtectedRoute><CollectorPickups /></ProtectedRoute>} />
      <Route path="/aggregator/inventory" element={<ProtectedRoute><AggregatorInventory /></ProtectedRoute>} />
      <Route path="/aggregator/inventory/:id" element={<ProtectedRoute><AggregatorLotDetails /></ProtectedRoute>} />
      <Route path="/aggregator/offers" element={<ProtectedRoute><AggregatorOffers /></ProtectedRoute>} />
      <Route path="/aggregator/offers/:id" element={<ProtectedRoute><AggregatorOfferDetails /></ProtectedRoute>} />
      <Route path="/recycler/facility" element={<ProtectedRoute><RecyclerFacility /></ProtectedRoute>} />
      <Route path="/recycler/offers" element={<ProtectedRoute><RecyclerOffers /></ProtectedRoute>} />
      <Route path="/recycler/offers/:id" element={<ProtectedRoute><RecyclerOfferDetails /></ProtectedRoute>} />
      <Route path="/verify/:token" element={<VerifyHandover />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
