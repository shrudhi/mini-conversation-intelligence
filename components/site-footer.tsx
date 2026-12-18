export function SiteFooter({ dark }: { dark?: boolean }) {
  return (
    <footer className={dark ? "site-footer dark" : "site-footer"}>
      <div className="wrap site-footer-inner">
        <p>VelaWear Care · portfolio demo</p>
        <a href="/case-study">Case study</a>
      </div>
    </footer>
  );
}
