import { Skeleton } from "@juveco/ui/components/skeleton";

/** La forma de las fichas mientras cargan: título, datos y la tabla de personas. */
export default function CensusSheetsSkeleton() {
  return (
    <div className="mx-auto max-w-[297mm] space-y-6 p-4">
      {[0, 1].map((sheet) => (
        <div key={sheet} className="space-y-4 rounded-sm bg-white p-8 shadow-sm">
          <Skeleton className="mx-auto h-5 w-96" />
          <div className="grid grid-cols-2 gap-x-8 gap-y-2">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-4" />
            ))}
          </div>
          <Skeleton className="h-48 w-full" />
        </div>
      ))}
    </div>
  );
}
