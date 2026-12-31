/** Grey boxes where the content will be. Used by every page in this folder. The home page is outside it, so its top shows at once. */
export default function Loading() {
  return (
    <>
      <p role="status" className="sr-only">
        กำลังโหลด
      </p>
      <div aria-hidden="true" data-testid="skeleton">
        <div className="page-header">
          <div className="wrap">
            <div className="bone bone-title" />
          </div>
        </div>
        <div className="wrap content">
          <div className="bone bone-heading" />
          <div className="bone bone-card" />
          <div className="bone bone-card" />
          <div className="bone bone-card" />
        </div>
      </div>
    </>
  );
}
