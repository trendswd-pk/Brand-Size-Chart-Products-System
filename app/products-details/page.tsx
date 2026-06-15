export default function ProductsDetailsPage() {
  return (
    <div className="p-4 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">Products Details</h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
          Manage product information linked to size charts and articles.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <p className="text-sm text-gray-500 dark:text-gray-400">No product details yet.</p>
      </div>
    </div>
  )
}
