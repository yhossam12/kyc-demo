import React from "react";
import { useImageUrl } from "../hooks/useImageUrl";

interface ProductImageProps {
  src?: string;
  imageUrl?: string;
  alt: string;
  className?: string;
}

const ProductImage: React.FC<ProductImageProps> = ({
  src,
  imageUrl,
  alt,
  className = "",
}) => {
  // Use either src or imageUrl prop
  const imageSrc = src || imageUrl || "";
  const {
    imageUrl: processedUrl,
    isLoading,
    hasError,
    handleLoad,
    handleError,
  } = useImageUrl(imageSrc);

  if (hasError && processedUrl.includes("placeholder")) {
    return (
      <div
        className={`bg-gray-200 flex items-center justify-center ${className}`}
      >
        <span className="text-gray-500 text-sm">Image not available</span>
      </div>
    );
  }

  return (
    <div className="relative">
      {isLoading && (
        <div
          className={`absolute inset-0 bg-gray-200 animate-pulse ${className}`}
        />
      )}
      <img
        src={processedUrl}
        alt={alt}
        className={className}
        onLoad={handleLoad}
        onError={handleError}
        loading="lazy"
      />
    </div>
  );
};

export default ProductImage;
