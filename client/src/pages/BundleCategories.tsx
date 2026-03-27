
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useGlobalLoading } from "@/hooks/useGlobalLoading";
import MainLayout from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Package, Search, ArrowRight } from "lucide-react";

interface BundleCategory {
  id: number;
  name: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

interface Bundle {
  id: number;
  name: string;
  categoryId?: number;
  status: string;
}

const BundleCategories = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const { showLoader, hideLoader } = useGlobalLoading();

  // Fetch bundle categories
  const {
    data: categories,
    isLoading: categoriesLoading,
    error: categoriesError,
  } = useQuery<BundleCategory[]>({
    queryKey: ["bundle-categories"],
    queryFn: async () => {
      showLoader("Loading categories...");
      try {
        const response = await fetch("/api/bundles");
        if (!response.ok) {
          throw new Error("Failed to fetch categories");
        }
        // For now, we'll get categories from bundles endpoint
        // In a real implementation, you'd have a separate categories endpoint
        const bundles = await response.json();
        
        // Extract unique categories from bundles
        const categoriesMap = new Map();
        bundles.forEach((bundle: any) => {
          if (bundle.category) {
            categoriesMap.set(bundle.category.id, bundle.category);
          }
        });
        
        const data = Array.from(categoriesMap.values());
        hideLoader();
        return data;
      } catch (error) {
        hideLoader();
        throw error;
      }
    },
  });

  // Fetch bundles to count items per category
  const { data: bundles } = useQuery<Bundle[]>({
    queryKey: ["bundles"],
    queryFn: async () => {
      const response = await fetch("/api/bundles");
      if (!response.ok) {
        throw new Error("Failed to fetch bundles");
      }
      return response.json();
    },
  });

  // Filter categories based on search
  const filteredCategories = categories?.filter((category) =>
    category.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    category.description?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Get bundle count for a category
  const getBundleCount = (categoryId: number) => {
    return bundles?.filter((bundle) => bundle.categoryId === categoryId && bundle.status === "active").length || 0;
  };

  // Use only API categories
  const displayCategories = filteredCategories || [];

  if (categoriesError) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold mb-4">Error Loading Categories</h2>
            <p className="text-gray-600">Please try again later</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="bg-gradient-to-l from-purple-500 to-cyan-500 text-white py-12 px-6 rounded-2xl text-center mb-8">
          <h1 className="text-4xl font-bold mb-4">Device Rental in Dubai</h1>
          <p className="text-xl text-white text-gray-600">
            Rent a wide range of iPads tailored to your business needs
          </p>
        </div>

        {/* Search */}
        <div className="max-w-2xl mx-auto mb-8">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
            <Input
              placeholder="Search categories..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 border-purple-500 border-2 focus:outline-none"
            />
          </div>
        </div>

        {/* Categories Grid */}
        {categoriesLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full" />
            ))}
          </div>
        ) : displayCategories && displayCategories.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayCategories.map((category) => {
              const bundleCount = getBundleCount(category.id);
              
              return (
                <Link
                  key={category.id}
                  href={`/bundles?category=${category.id}`}
                  className="block"
                >
                  <Card className="h-full cursor-pointer transition-all duration-200 hover:shadow-lg hover:scale-[1.02] border-gray-200 group">
                    <CardHeader className="pb-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="p-3 bg-purple-100 rounded-lg w-fit">
                          <Package className="h-6 w-6 text-purple-600" />
                        </div>
                        <ArrowRight className="h-5 w-5 text-gray-400 group-hover:text-purple-600 transition-colors" />
                      </div>
                      <CardTitle className="text-xl font-bold text-gray-900 group-hover:text-purple-600 transition-colors">
                        {category.name}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <p className="text-gray-600 mb-4 line-clamp-3">
                        {category.description || "Explore our selection of premium devices in this category"}
                      </p>
                      
                      <div className="flex items-center justify-between">
                        <Badge 
                          variant={category.status === "active" ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {bundleCount} {bundleCount === 1 ? "Bundle" : "Bundles"}
                        </Badge>
                        
                        <div className="text-sm text-purple-600 font-medium group-hover:underline bg-gradient-to-l from-purple-500 to-cyan-500 text-white p-2 rounded">
                          View Bundles
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-12">
            <Package className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-600 mb-2">
              {searchTerm ? "No categories found" : "No categories available"}
            </h3>
            <p className="text-gray-500">
              {searchTerm 
                ? "Try adjusting your search terms" 
                : "Check back later for new categories"
              }
            </p>
          </div>
        )}

        {/* Call to Action */}
        <div className="text-center mt-12">
          <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-12 px-6 rounded-2xl">
            <h2 className="text-3xl font-bold mb-4">
              Can't find what you're looking for?
            </h2>
            <p className="text-xl mb-6 opacity-90">
              Contact our team for custom bundle solutions tailored to your business needs
            </p>
            <a href="https://business.revent.store/explore/contact-us" target="_blank">
              <button className="bg-white text-purple-600 hover:bg-gray-100 px-8 py-3 rounded-full font-semibold transition-colors">
                Get In Touch
              </button>
            </a>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default BundleCategories;
