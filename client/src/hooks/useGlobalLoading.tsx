
import { useLoading } from "@/context/LoadingContext";

export const useGlobalLoading = () => {
  const { setLoading, setLoadingMessage } = useLoading();

  const showLoader = (message?: string) => {
    if (message) {
      setLoadingMessage(message);
    }
    setLoading(true);
  };

  const hideLoader = () => {
    setLoading(false);
  };

  return { showLoader, hideLoader };
};
