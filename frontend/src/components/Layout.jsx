import Navbar from './Navbar';

/**
 * Shared application shell wrapping all MediQueue pages.
 */
export default function Layout({ children }) {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">{children}</main>
      <footer className="app-footer">
        <div className="footer-inner">
          <span>MediQueue • Smart Hospital Queue Management</span>
          <span>Live queue updates &amp; staff triage</span>
        </div>
      </footer>
    </div>
  );
}
