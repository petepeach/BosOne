import "./court.css";

/** Grey boxes in the shape of one court's page. */
export default function Loading() {
  return (
    <>
      <p role="status" className="sr-only">
        กำลังโหลด
      </p>
      <div aria-hidden="true" data-testid="skeleton">
        <div className="page-header court-top">
          <div className="court-top-picture bone" />
          <div className="wrap">
            <div className="bone bone-title" />
          </div>
        </div>
        <div className="wrap content court-page">
          <div className="bone bone-card" />
          <div className="bone bone-card" />
        </div>
      </div>
    </>
  );
}
