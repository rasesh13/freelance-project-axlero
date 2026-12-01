export default function NotFoundPage({ setCurrentPage }) {
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <p className="text-7xl font-bold text-[#F36B21]">404</p>
      <h1 className="mt-4 text-2xl font-semibold text-[#171717]">Page not found</h1>
      <p className="mt-2 max-w-md text-[#171717]/70">
        The page you're looking for doesn't exist or has moved.
      </p>
      <button
        onClick={() => setCurrentPage('home')}
        className="mt-6 rounded-full bg-[#171717] px-6 py-3 text-sm font-medium text-white hover:opacity-90"
      >
        Back to home
      </button>
    </section>
  );
}
