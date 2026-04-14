import { use, useCallback , useEffect, useRef} from "react";

interface UseInfiniteScrollProps {
  status : "CanLoadMore" | "LoadingMore" | "Exhausted" | "LoadingFirstPage",
  loadMore: (numItems: number) => void,
  loadSize?: number,
  observerEnabled?: boolean
};

export const useInfiniteScroll = ({
    status,loadMore,loadSize,observerEnabled = true
}: UseInfiniteScrollProps) => {
    const topElementRef = useRef<HTMLDivElement>(null);

    const handleLoadMore = useCallback(() => {
        if(status === "CanLoadMore"){
            loadMore(loadSize || 10);
        }
    }, [status, loadMore, loadSize]);

    useEffect(() => {
        const topElement = topElementRef.current;
        if (!(topElement && observerEnabled)) return;

        const oberver = new IntersectionObserver(
            ([entry]) => {
                if (entry?.isIntersecting) {
                    handleLoadMore();
                }
            },
            {threshold: 0.1}
        )
        oberver.observe(topElement);

        return () => {
            oberver.disconnect();
        };
    },[handleLoadMore, observerEnabled]);

    return{
        topElementRef,
        handleLoadMore,
        canLoadMore: status === "CanLoadMore",
        isLoadingMore: status === "LoadingMore",
        isExhausted: status === "Exhausted",
        isLoadingFirstPage: status === "LoadingFirstPage",
    };
};
