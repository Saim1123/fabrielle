export const ProductLoadingRows = () => {
  return (
    <div
      className="admin-product-loading"
      role="status"
      aria-label="Loading products"
    >
      <span className="admin-sr-only">Loading products…</span>
      {Array.from({ length: 4 }, (_, index) => (
        <div
          className="admin-product-loading__row"
          key={index}
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
};
