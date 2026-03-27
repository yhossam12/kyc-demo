import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import SEO from "@/components/SEO";
import { useAuth } from "@/hooks/useAuth";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CalendarIcon,
  PhoneIcon,
  Smartphone,
  Calendar,
  Clock,
  ChevronRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import PriceDisplay from "@/components/PriceDisplay";
import { useCurrency } from "@/hooks/useCurrency";
import { useLanguage } from "@/hooks/useLanguage";

interface Product {
  id: number;
  name: string;
  imageUrl: string;
  price3Months: number;
  price6Months: number;
  price12Months: number;
  isPopular: boolean;
  isNew: boolean;
}

interface BlogPost {
  id: number;
  title: string;
  excerpt: string;
  imageUrl: string;
  publishedDate: string;
  slug?: string;
}

const Home = () => {
   const { isAuthenticated } = useAuth();
  const { formatPrice } = useCurrency();
  const { translate, currentLanguage } = useLanguage();
  const { data: products, isLoading: isLoadingProducts } = useQuery<Product[]>({
    queryKey: ["/api/products"],
  });

  // Fetch recent blog posts for homepage (limit to 3 posts)
  const {
    data: blogData,
    isLoading: isLoadingBlogPosts,
    error: blogError,
  } = useQuery<{posts: BlogPost[]; pagination: any}>({
    queryKey: ["/api/blog?limit=6"],
    queryFn: async () => {
      const response = await fetch("/api/blog?limit=6");
      if (!response.ok) {
        throw new Error("Network response was not ok");
      }
      return response.json();
    }
  });

    const recentBlogPosts = blogData?.posts
    ?.sort((a, b) => new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime()) || [];


  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(
      currentLanguage === "ar" ? "ar-AE" : "en-US",
      {
        year: "numeric",
        month: "long",
        day: "numeric",
      },
    );
  };

  const featuredProducts = products?.slice(0, 4) || [];


  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Revent Business",
    "url": window.location.origin,
    "logo": `${window.location.origin}/assets/cardwebsite.jpg`,
    "description": "Revent offers flexible B2B device rental subscription options in Dubai UAE. Rent the latest IT equipment, mobile phones, laptops & more for your business.",
    "address": {
      "@type": "PostalAddress",
      "addressCountry": "AE",
      "addressRegion": "Dubai"
    },
    "contactPoint": {
      "@type": "ContactPoint",
      "telephone": "+971501416922",
      "contactType": "Customer Service",
      "areaServed": ["AE", "SA"],
      "availableLanguage": ["English", "Arabic"]
    },
    "sameAs": [
      "https://wa.me/971501416922"
    ],
    "foundingDate": "2020",
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.8",
      "reviewCount": "50"
    },
    "offers": {
      "@type": "AggregateOffer",
      "priceCurrency": "AED",
      "lowPrice": "30",
      "highPrice": "500",
      "offerCount": "500"
    }
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "Revent Business",
    "url": window.location.origin,
    "potentialAction": {
      "@type": "SearchAction",
      "target": `${window.location.origin}/products?search={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [{
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": window.location.origin
    }]
  };

  const combinedSchema = {
    "@context": "https://schema.org",
    "@graph": [organizationSchema, websiteSchema, breadcrumbSchema]
  };

  return (
    <MainLayout>
      <SEO
        title="Business Device Rental Subscription - Laptops, Mobiles in UAE"
        description="Revent offers flexible B2B device rental and subscription options in Dubai UAE. For businesses seeking the latest in IT, Mobile Phones, laptops & More."
        canonical="/"
        keywords="device rental Dubai, laptop rental UAE, mobile phone rental, IT equipment rental, business device subscription"
        schema={combinedSchema}
      />
      {/* Hero Section - Modern & Animated */}
      <section className="relative min-h-screen bg-gradient-to-br from-indigo-900 via-blue-900 to-purple-900 text-white overflow-hidden">
        {/* Animated Background Elements */}
        <div className="absolute inset-0">
          <div className="absolute top-20 left-10 w-72 h-72 bg-blue-400 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse"></div>
          <div className="absolute top-40 right-10 w-72 h-72 bg-purple-400 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse" style={{animationDelay: '2s'}}></div>
          <div className="absolute -bottom-8 left-20 w-72 h-72 bg-pink-400 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse" style={{animationDelay: '4s'}}></div>
        </div>

        {/* Floating Particles */}
        <div className="absolute inset-0">
          {Array.from({length: 50}).map((_, i) => (
            <div
              key={i}
              className="absolute w-2 h-2 bg-white rounded-full opacity-20 animate-float"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 5}s`,
                animationDuration: `${3 + Math.random() * 4}s`
              }}
            />
          ))}
        </div>

        <div className="container mx-auto px-4 py-16 relative z-10 min-h-screen flex items-center">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center w-full">
            {/* Left Content */}
            <div className="text-center lg:text-left space-y-8">
              {/* Badge */}
              <div className="inline-flex items-center px-4 py-2 rounded-full bg-white/10 backdrop-blur-md border border-white/20 animate-fade-in">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse mr-2"></span>
                <span className="text-sm font-medium">Now Available in UAE & KSA</span>
              </div>

              {/* Main Heading */}
              <div className="space-y-4 animate-slide-in-left">
                <h1 className="text-5xl md:text-7xl font-black leading-tight">
                  <span className="bg-gradient-to-r from-white via-blue-100 to-purple-100 bg-clip-text text-transparent">
                    {translate("home.hero.title")}
                  </span>
                </h1>
                <div className="flex items-center justify-center lg:justify-start space-x-4">
                  <div className="h-1 w-16 bg-gradient-to-r from-blue-400 to-purple-400 rounded-full"></div>
                  <span className="text-blue-200 font-medium tracking-wider">DEVICE RENTAL</span>
                  <div className="h-1 w-16 bg-gradient-to-r from-purple-400 to-pink-400 rounded-full"></div>
                </div>
              </div>

              {/* Subtitle */}
              <p className="text-xl md:text-2xl text-blue-100 leading-relaxed max-w-2xl animate-slide-in-left" style={{animationDelay: '0.2s'}}>
                {translate("home.hero.subtitle")}
              </p>

              {/* Statistics */}
              <div className="flex flex-wrap justify-center lg:justify-start gap-8 animate-slide-in-left" style={{animationDelay: '0.4s'}}>
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">500+</div>
                  <div className="text-blue-200 text-sm">Devices</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">40+</div>
                  <div className="text-blue-200 text-sm">Companies</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">48hrs</div>
                  <div className="text-blue-200 text-sm">Delivery</div>
                </div>
              </div>

              {/* CTA Buttons */}
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start animate-slide-in-left" style={{animationDelay: '0.6s'}}>
                <Link href="/products">
                  <Button className="group relative px-8 py-4 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-semibold rounded-xl shadow-2xl transform hover:scale-105 transition-all duration-300 border-0">
                    <span className="relative z-10 flex items-center">
                      {translate("home.hero.cta.browse")}
                      <svg className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                    </span>
                  </Button>
                </Link>
                <Link href="/about">
                  <Button
                    variant="outline"
                    className="px-8 py-4 bg-white/10 backdrop-blur-md hover:bg-white/20 text-white border border-white/30 hover:border-white/50 font-semibold rounded-xl transform hover:scale-105 transition-all duration-300"
                  >
                    {translate("home.hero.cta.learn")}
                  </Button>
                </Link>
              </div>

              {/* Trust Indicators */}
              <div className="flex items-center justify-center lg:justify-start space-x-6 pt-8 animate-fade-in" style={{animationDelay: '0.8s'}}>
                <div className="flex items-center space-x-2">
                  <div className="flex -space-x-1">
                    {[...Array(5)].map((_, i) => (
                      <div key={i} className="w-6 h-6 rounded-full bg-gradient-to-r from-yellow-400 to-orange-400 border-2 border-white"></div>
                    ))}
                  </div>
                  <span className="text-blue-200 text-sm">{translate("trstest.business","Trusted by 50+ businesses")}</span>
                </div>
              </div>
            </div>

            {/* Right Content - 3D Device Showcase */}
            <div className="relative animate-slide-in-right">
              {/* Main Device Image Container */}
              <div className="relative">
                {/* Floating background elements */}
                <div className="absolute -inset-4">
                  <div className="w-full h-full bg-gradient-to-r from-blue-500/20 to-purple-500/20 rounded-3xl blur-3xl"></div>
                </div>
                
                {/* Device Stack */}
                <div className="relative z-10 space-y-6">
                  {/* Main Featured Device */}
                  <div className="relative transform hover:scale-105 transition-all duration-500 animate-float">
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-400/20 to-purple-400/20 rounded-2xl blur-xl"></div>
                    <div className="relative bg-white/10 backdrop-blur-xl rounded-2xl p-6 border border-white/20">
                      <img
                        src="https://images.unsplash.com/photo-1695639526461-7244f263119c?q=80&w=2064&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D"
                        alt={translate("home.hero.title")}
                        className="w-full h-64 object-cover rounded-xl shadow-2xl"
                      />
                      <div className="absolute top-2 right-2 bg-green-400 text-green-900 px-3 py-1 rounded-full text-xs font-bold animate-pulse">
                        Available Now
                      </div>
                    </div>
                  </div>

                  {/* Secondary Devices */}
                  <div className="grid grid-cols-2 gap-4">
                    <Link href="/products?category=smartphones">
                      <div className="transform hover:scale-105 transition-all duration-300 animate-float cursor-pointer" style={{animationDelay: '1s'}}>
                        <div className="bg-white/5 backdrop-blur-xl rounded-xl p-4 border border-white/10">
                          <div className="w-full h-24 bg-gradient-to-br from-blue-400 to-purple-500 rounded-lg flex items-center justify-center">
                            <Smartphone className="w-8 h-8 text-white" />
                          </div>
                          <p className="text-white text-sm mt-2 font-medium">Smartphones</p>
                        </div>
                      </div>
                    </Link>

                    <Link href="/products?category=laptops">
                      <div className="transform hover:scale-105 transition-all duration-300 animate-float cursor-pointer" style={{animationDelay: '1.5s'}}>
                        <div className="bg-white/5 backdrop-blur-xl rounded-xl p-4 border border-white/10">
                          <div className="w-full h-24 bg-gradient-to-br from-purple-400 to-pink-500 rounded-lg flex items-center justify-center">
                            <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <p className="text-white text-sm mt-2 font-medium">Laptops</p>
                        </div>
                      </div>
                    </Link>
                  </div>
                </div>

                {/* Floating Action Buttons */}
                <div className="fixed -right-0 top-1/2 transform -translate-y-1/2 mr-2 space-y-3 z-10">
                  <a 
                    href="https://wa.me/971501416922" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="w-12 h-12 bg-primary hover:bg-secondary backdrop-blur-md rounded-full flex items-center justify-center border border-white/20 transition-all cursor-pointer animate-pulse"
                  >
                    <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
                    </svg>
                  </a>
                  {/* <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center border border-white/20 hover:bg-white/20 transition-all cursor-pointer animate-pulse" style={{animationDelay: '1s'}}>
                    <CalendarIcon className="w-5 h-5 text-white" />
                  </div> */}
                </div>
              </div>
            </div>
          </div>

          {/* Scroll Indicator */}
          <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 animate-bounce">
            <div className="flex flex-col items-center space-y-2">
              <span className="text-blue-200 text-sm">Scroll to explore</span>
              <div className="w-6 h-10 border-2 border-white/30 rounded-full flex justify-center">
                <div className="w-1 h-3 bg-white rounded-full mt-2 animate-pulse"></div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Wave */}
        <div className="absolute bottom-0 left-0 w-full">
          <svg className="relative block w-full h-20" viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path d="M0,0V46.29c47.79,22.2,103.59,32.17,158,28,70.36-5.37,136.33-33.31,206.8-37.5C438.64,32.43,512.34,53.67,583,72.05c69.27,18,138.3,24.88,209.4,13.08,36.15-6,69.85-17.84,104.45-29.34C989.49,25,1113-14.29,1200,52.47V0Z" fill="white" opacity="0.1"/>
          </svg>
        </div>
      </section>

      {/* Brand Carousel Section */}
      <section className="py-12 bg-background">
        <div className="container mx-auto px-12">
          <Carousel className="w-full" opts={{ align: "start", loop: true }}>
            <CarouselContent className="-ml-4">
              <CarouselItem className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/6">
                <div className="p-4">
                  <img
                    src="/assets/apple-logo.svg"
                    alt="Apple"
                    className="h-12 w-auto mx-auto grayscale hover:grayscale-0 transition-all"
                  />
                </div>
              </CarouselItem>
              <CarouselItem className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/6">
                <div className="p-4">
                  <img
                    src="/assets/samsung-logo.svg"
                    alt="Samsung"
                    className="h-12 w-auto mx-auto grayscale hover:grayscale-0 transition-all"
                  />
                </div>
              </CarouselItem>
              <CarouselItem className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/6">
                <div className="p-4">
                  <img
                    src="/assets/dell-logo.svg"
                    alt="Dell"
                    className="h-12 w-auto mx-auto grayscale hover:grayscale-0 transition-all"
                  />
                </div>
              </CarouselItem>
              <CarouselItem className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/6">
                <div className="p-4">
                  <img
                    src="/assets/lenovo-logo.svg"
                    alt="Lenovo"
                    className="h-12 w-auto mx-auto grayscale hover:grayscale-0 transition-all"
                  />
                </div>
              </CarouselItem>
              <CarouselItem className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/6">
                <div className="p-4">
                  <img
                    src="/assets/hp-logo.svg"
                    alt="HP"
                    className="h-12 w-auto mx-auto grayscale hover:grayscale-0 transition-all"
                  />
                </div>
              </CarouselItem>
              <CarouselItem className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/6">
                <div className="p-4">
                  <img
                    src="/assets/microsoft-logo.svg"
                    alt="Microsoft"
                    className="h-12 w-auto mx-auto grayscale hover:grayscale-0 transition-all"
                  />
                </div>
              </CarouselItem>
            </CarouselContent>
            <CarouselPrevious />
            <CarouselNext />
          </Carousel>
        </div>
      </section>
      {/* Rental Options Section */}
      <section className="py-12 bg-background">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-8">
            {translate("home.plans.title")}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <Card className="bg-accent hover:shadow-md transition border border-gray-100 dark:hover:bg-gray-50">
              <CardContent className="p-8 text-center">
                <div className="inline-block p-4 rounded-full bg-blue-100 text-primary mb-4">
                  <Calendar className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-semibold mb-2 text-foreground dark:text-primary">
                  {translate("home.plans.3month.title")}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {translate("home.plans.3month.desc")}
                </p>
                <span className="block text-primary font-bold text-2xl mb-4">
                  {translate("home.products.from")}{" "}
                  <PriceDisplay priceInCents={99} period="month" />
                </span>
                  <Link href="/quote-request">
                  <Button
                    variant="outline"
                    className="bg-transparent hover:bg-primary text-primary hover:text-white border border-primary"
                  >
                    {translate("plans.cta")}
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="bg-accent hover:shadow-md transition border border-gray-100">
              <CardContent className="p-8 text-center">
                <div className="inline-block p-4 rounded-full bg-green-100 text-green-600 mb-4">
                  <Calendar className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-semibold mb-2">
                  {translate("home.plans.6month.title")}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {translate("home.plans.6month.desc")}
                </p>
                <span className="block text-green-600 font-bold text-2xl mb-4">
                  {translate("home.products.from")}{" "}
                  <PriceDisplay priceInCents={79} period="month" />
                </span>
                  <Link href="/quote-request">
                  <Button className="bg-green-600 hover:bg-green-700">
                    {translate("plans.cta")}
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="bg-accent hover:shadow-md transition border border-gray-100">
              <CardContent className="p-8 text-center">
                <div className="inline-block p-4 rounded-full bg-amber-100 text-amber-600 mb-4">
                  <Calendar className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-semibold mb-2">
                  {translate("home.plans.12month.title")}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {translate("home.plans.12month.desc")}
                </p>
                <span className="block text-amber-600 font-bold text-2xl mb-4">
                  {translate("home.products.from")}{" "}
                  <PriceDisplay priceInCents={49} period="month" />
                </span>
                  <Link href="/quote-request">
                  <Button
                    variant="outline"
                    className="bg-transparent hover:bg-amber-600 text-amber-600 hover:text-white border border-amber-600"
                  >
                    {translate("plans.cta")}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>
      {/* Designed for Success Section */}
      <section className="py-16 bg-border">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center text-foreground mb-16">
            Designed for success
          </h2>
          <Tabs defaultValue="delivery" className="w-full">
            {/* Mobile Layout */}
            <div className="lg:hidden">
              <TabsList className="grid grid-cols-1 gap-2 bg-transparent h-fit mb-6">
                <TabsTrigger
                  value="delivery"
                  className="flex items-center gap-3 px-4 py-3 rounded-lg transition-all justify-start w-full data-[state=active]:bg-purple-100 data-[state=active]:text-purple-600 data-[state=inactive]:bg-white data-[state=inactive]:text-muted-foreground shadow-sm"
                >
                  <div className="p-2 rounded-lg bg-purple-50">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13 10V3L4 14h7v7l9-11h-7z"
                      />
                    </svg>
                  </div>
                  <span className="font-medium">For Delivery & Logistics</span>
                </TabsTrigger>
                <TabsTrigger
                  value="sales"
                  className="flex items-center gap-3 px-4 py-3 rounded-lg transition-all justify-start w-full data-[state=active]:bg-blue-100 data-[state=active]:text-blue-600 data-[state=inactive]:bg-white data-[state=inactive]:text-muted-foreground shadow-sm"
                >
                  <div className="p-2 rounded-lg bg-blue-50">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                      />
                    </svg>
                  </div>
                  <span className="font-medium">For Sales Teams</span>
                </TabsTrigger>
                <TabsTrigger
                  value="startup"
                  className="flex items-center gap-3 px-4 py-3 rounded-lg transition-all justify-start w-full data-[state=active]:bg-green-100 data-[state=active]:text-green-600 data-[state=inactive]:bg-white data-[state=inactive]:text-muted-foreground shadow-sm"
                >
                  <div className="p-2 rounded-lg bg-green-50">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                      />
                    </svg>
                  </div>
                  <span className="font-medium">For Startups</span>
                </TabsTrigger>
              </TabsList>
              {/* Mobile Content */}
              <div className="space-y-6">
                <TabsContent value="delivery" className="mt-0">
                  <div className="bg-white rounded-xl p-6 shadow-sm">
                    <div className="mb-4">
                      <img
                        src="/assets/delivery.svg"
                        alt="Delivery logistics"
                        className="w-full h-48 object-contain rounded-lg"
                      />
                    </div>
                    <h3 className="text-xl font-semibold mb-3 text-purple-600">
                      For Delivery & Logistics
                    </h3>
                    <p className="text-muted-foreground leading-relaxed">
                      Equip your delivery teams with long battery-life phones.
                      With devices starting at AED 30/month, expand to new
                      regions without worrying about device costs.
                    </p>
                  </div>
                </TabsContent>
                <TabsContent value="sales" className="mt-0">
                  <div className="bg-white rounded-xl p-6 shadow-sm">
                    <div className="mb-4">
                      <img
                        src="/assets/sales.svg"
                        alt="Sales and marketing"
                        className="w-full h-48 object-contain rounded-lg"
                      />
                    </div>
                    <h3 className="text-xl font-semibold mb-3 text-blue-600">
                      For Sales Teams
                    </h3>
                    <p className="text-muted-foreground leading-relaxed">
                      Make your products come to life using iPads to showcase
                      your best features. Lightweight and feature-rich, they can
                      take your sales game to next level.
                    </p>
                  </div>
                </TabsContent>
                <TabsContent value="startup" className="mt-0">
                  <div className="bg-white rounded-xl p-6 shadow-sm">
                    <div className="mb-4">
                      <img
                        src="/assets/startup.svg"
                        alt="Startup Business"
                        className="w-full h-48 object-contain rounded-lg"
                      />
                    </div>
                    <h3 className="text-xl font-semibold mb-3 text-green-600">
                      For Startups
                    </h3>
                    <p className="text-muted-foreground leading-relaxed">
                      Get a full IT solution for your company. Laptops for your
                      team members, a ticketing system to resolve issues,
                      managing your SaaS spends - Revent can provide you the
                      tools to help you set up quickly and focus on your
                      business.
                    </p>
                  </div>
                </TabsContent>
              </div>
            </div>
            {/* Desktop Layout */}
            <div className="hidden lg:block">
              <div className="grid grid-cols-12 gap-8 mt-8">
                <TabsList className="col-span-3 flex flex-col space-y-2 bg-transparent h-fit">
                  <TabsTrigger
                    value="delivery"
                    className="flex items-center gap-2 px-6 py-3 rounded-lg transition-all justify-start data-[state=active]:bg-purple-100 data-[state=active]:text-primary data-[state=active]:dark:text-accent data-[state=inactive]:bg-background dark:text-foreground text-muted-foreground"
                  >
                    <div className="p-2 rounded-lg data-[state=active]:bg-purple-100 data-[state=inactive]:bg-gray-100">
                      <svg
                        className="w-6 h-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 10V3L4 14h7v7l9-11h-7z"
                        />
                      </svg>
                    </div>
                    For Delivery & Logistics
                  </TabsTrigger>
                  <TabsTrigger
                    value="sales"
                    className="flex items-center gap-2 px-6 py-3 rounded-lg transition-all justify-start data-[state=active]:bg-blue-100 data-[state=active]:text-blue-600 data-[state=inactive]:bg-background data-[state=inactive]:text-muted-foreground"
                  >
                    <div className="p-2 rounded-lg data-[state=active]:bg-blue-100 data-[state=inactive]:bg-gray-100">
                      <svg
                        className="w-6 h-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                        />
                      </svg>
                    </div>
                    For Sales Teams
                  </TabsTrigger>
                  <TabsTrigger
                    value="startup"
                    className="flex items-center gap-2 px-6 py-3 rounded-lg transition-all justify-start data-[state=active]:bg-green-100 data-[state=active]:text-green-600 data-[state=inactive]:bg-background data-[state=inactive]:text-muted-foreground"
                  >
                    <div className="p-2 rounded-lg data-[state=active]:bg-green-100 data-[state=inactive]:bg-gray-100">
                      <svg
                        className="w-6 h-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                        />
                      </svg>
                    </div>
                    For Startups
                  </TabsTrigger>
                </TabsList>
                <div className="col-span-5">
                  <TabsContent value="delivery" className="mt-0">
                    <div className="p-6">
                      <h3 className="text-2xl font-semibold mb-4">
                        For Delivery & Logistics
                      </h3>
                      <p className="text-muted-foreground text-lg mb-6">
                        Equip your delivery teams with long battery-life phones.
                        With devices starting at AED 30/month, expand to new
                        regions without worrying about device costs.
                      </p>
                    </div>
                  </TabsContent>
                  <TabsContent value="sales" className="mt-0">
                    <div className="p-6">
                      <h3 className="text-2xl font-semibold mb-4">
                        For Sales Teams
                      </h3>
                      <p className="text-muted-foreground text-lg mb-6">
                        Make your products come to life using iPads to showcase
                        your best features. Lightweight and feature-rich, they can
                        take your sales game to next level.
                      </p>
                    </div>
                  </TabsContent>
                  <TabsContent value="startup" className="mt-0">
                    <div className="p-6">
                      <h3 className="text-2xl font-semibold mb-4">
                        For Startups
                      </h3>
                      <p className="text-muted-foreground text-lg mb-6">
                        Get a full IT solution for your company. Laptops for your
                        team members, a ticketing system to resolve issues,
                        managing your SaaS spends - Revent can provide you the
                        tools to help you set up quickly and focus on your
                        business.
                      </p>
                    </div>
                  </TabsContent>
                </div>
                <div className="col-span-4">
                  <TabsContent value="delivery" className="mt-0">
                    <img
                      src="/assets/delivery.svg"
                      alt="Delivery logistics"
                      className="w-full h-auto rounded-lg shadow-lg"
                    />
                  </TabsContent>
                  <TabsContent value="sales" className="mt-0">
                    <img
                      src="/assets/sales.svg"
                      alt="Sales and marketing"
                      className="w-full h-auto rounded-lg shadow-lg"
                    />
                  </TabsContent>
                  <TabsContent value="startup" className="mt-0">
                    <img
                      src="/assets/startup.svg"
                      alt="Startup Business"
                      className="w-full h-auto rounded-lg shadow-lg"
                    />
                  </TabsContent>
                </div>
              </div>
            </div>
          </Tabs>
        </div>
      </section>
      {/* Rent the Latest Tech Devices - Animated Section */}
      <section className="py-20 bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 relative overflow-hidden">
        {/* Animated Background Elements */}
        <div className="absolute inset-0">
          <div className="absolute top-20 left-10 w-20 h-20 bg-blue-200 rounded-full opacity-20 animate-pulse"></div>
          <div className="absolute top-40 right-20 w-16 h-16 bg-purple-200 rounded-full opacity-30 animate-bounce" style={{animationDelay: '1s'}}></div>
          <div className="absolute bottom-20 left-1/4 w-12 h-12 bg-indigo-200 rounded-full opacity-25 animate-pulse" style={{animationDelay: '2s'}}></div>
          <div className="absolute bottom-40 right-1/3 w-8 h-8 bg-pink-200 rounded-full opacity-20 animate-bounce" style={{animationDelay: '0.5s'}}></div>
        </div>

        <div className="container mx-auto px-4 relative z-10">
          {/* Header Section */}
          <div className="text-center mb-16">
            <div className="inline-block mb-6">
              <div className="flex items-center justify-center space-x-2 mb-4">
                <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg flex items-center justify-center animate-pulse">
                  <Smartphone className="w-6 h-6 text-white" />
                </div>
                <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-blue-500 rounded-lg flex items-center justify-center animate-pulse" style={{animationDelay: '0.5s'}}>
                  <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 0V17m0-10a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-lg flex items-center justify-center animate-pulse" style={{animationDelay: '1s'}}>
                  <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>
            </div>

            <h2 className="text-5xl font-bold bg-gradient-to-r from-gray-800 via-blue-600 to-purple-600 bg-clip-text text-transparent mb-6">
              Rent the Latest Tech Devices
            </h2>
            <p className="text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed dark:text-primary">
              Access cutting-edge technology without the commitment. From smartphones to laptops, 
              get the devices you need with flexible rental plans.
            </p>

            {/* Animated Stats */}
            <div className="flex justify-center items-center space-x-8 mt-8">
              <div className="text-center animate-fade-in">
                <div className="text-3xl font-bold text-blue-600">500+</div>
                <div className="text-sm text-muted-foreground dark:text-primary">Devices Available</div>
              </div>
              <div className="w-px h-12 bg-gray-300"></div>
              <div className="text-center animate-fade-in" style={{animationDelay: '0.5s'}}>
                <div className="text-3xl font-bold text-green-600">48hrs</div>
                <div className="text-sm text-muted-foreground dark:text-black">Quick Delivery</div>
              </div>
              <div className="w-px h-12 bg-gray-300"></div>
              <div className="text-center animate-fade-in" style={{animationDelay: '1s'}}>
                <div className="text-3xl font-bold text-purple-600">24/7</div>
                <div className="text-sm text-muted-foreground dark:text-gray-600">Support</div>
              </div>
            </div>
          </div>

          {/* Products Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {isLoadingProducts
              ? Array(4)
                  .fill(0)
                  .map((_, index) => (
                    <div key={index} className="animate-pulse">
                      <Card className="overflow-hidden border-0 shadow-lg bg-white/80 backdrop-blur-sm">
                        <Skeleton className="h-64 w-full" />
                        <CardContent className="p-6">
                          <Skeleton className="h-6 w-3/4 mb-3" />
                          <div className="flex flex-wrap gap-2 mb-4">
                            <Skeleton className="h-5 w-16" />
                            <Skeleton className="h-5 w-16" />
                            <Skeleton className="h-5 w-16" />
                          </div>
                          <div className="flex justify-between items-center">
                            <Skeleton className="h-5 w-20" />
                            <Skeleton className="h-10 w-28" />
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  ))
              : featuredProducts.map((product, index) => (
                  <div 
                    key={product.id} 
                    className="group animate-fade-in-up"
                    style={{animationDelay: `${index * 0.2}s`}}
                  >
                    <Card className="overflow-hidden border-0 shadow-lg hover:shadow-2xl transition-all duration-500 bg-white/90 backdrop-blur-sm hover:bg-white group-hover:scale-105 transform">
                      <div className="relative h-64 overflow-hidden">
                        {product.isPopular && (
                          <span className="absolute top-4 right-4 z-20 bg-gradient-to-r from-amber-400 to-orange-500 text-white text-xs font-bold px-3 py-1 rounded-full animate-pulse">
                            {translate("home.products.badge.popular")}
                          </span>
                        )}
                        {product.isNew && (
                          <span className="absolute top-4 right-4 z-20 bg-gradient-to-r from-green-400 to-emerald-500 text-white text-xs font-bold px-3 py-1 rounded-full animate-pulse">
                            {translate("home.products.badge.new")}
                          </span>
                        )}

                        {/* Gradient overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent z-10 group-hover:from-black/40 transition-all duration-300"></div>

                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-500"
                        />

                        {/* Floating action button */}
                        <div className="absolute bottom-4 right-4 z-20">
                          <div className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 hover:scale-110">
                            <ChevronRight className="w-5 h-5 text-muted-foreground" />
                          </div>
                        </div>
                      </div>

                      <CardContent className="p-6">
                        <h3 className="text-xl font-bold mb-3 group-hover:text-blue-600 transition-colors duration-300">
                          {product.name}
                        </h3>

                        <div className="flex flex-wrap gap-2 mb-4">
                          <Badge className="hover:from-blue-200 hover:to-blue-100 border-0 transition-all duration-300">
                            {translate("home.products.badge.3month")}
                          </Badge>
                          <Badge className="hover:from-green-200 hover:to-green-100 border-0 transition-all duration-300">
                            {translate("home.products.badge.6month")}
                          </Badge>
                          <Badge className="text-white hover:from-amber-200 hover:to-amber-100 border-0 transition-all duration-300">
                            {translate("home.products.badge.12month")}
                          </Badge>
                        </div>

                        <div className="flex justify-between items-center">
                          <div className="text-left">
                            <div className="text-sm text-muted-foreground">Starting from</div>
                            <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                              <PriceDisplay
                                priceInCents={product.price12Months}
                                period="month"
                                size="sm"
                              />
                            </span>
                          </div>
                          <Link href={`/products/${product.id}`}>
                            <Button className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white border-0 shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-300 px-2 py-2.5">
                              Rent Now
                            </Button>
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                ))}
          </div>

          {/* Call to Action */}
          <div className="text-center mt-16">
            <div className="inline-flex items-center space-x-4 bg-white/80 backdrop-blur-sm rounded-2xl px-8 py-4 shadow-xl">
              <div className="flex -space-x-2">
                <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full border-2 border-white"></div>
                <div className="w-10 h-10 bg-gradient-to-r from-green-500 to-blue-500 rounded-full border-2 border-white"></div>
                <div className="w-10 h-10 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full border-2 border-white"></div>
              </div>
              <div className="text-left">
                <div className="text-sm text-muted-foreground">Ready to get started?</div>
                <Link href="/products">
                  <span className="text-lg font-semibold text-blue-600 hover:text-blue-700 cursor-pointer transition-colors">
                    Browse All Devices →
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* Supercharge Section */}
      <section className="py-16 bg-background relative overflow-hidden">
        <div className="absolute inset-0 grid grid-cols-12 gap-4 p-4">
          {Array(48)
            .fill(0)
            .map((_, i) => (
              <div key={i} className="w-2 h-2 rounded-full bg-purple-100"></div>
            ))}
        </div>
        <div className="container mx-auto px-4 relative">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">
              Supercharge your business with Revent
            </h2>
            <p className="text-muted-foreground">
              Get exclusive discounts to SaaS and other B2B services as a Revent
              customer.
              <br />
              Accelerate your business growth with Revent
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-background rounded-lg p-6 shadow-sm">
              <img
                src="/assets/tasktracker.svg"
                alt="TaskTracker"
                className="w-full h-32 object-contain mb-4 dark:bg-gray-300 dark:rounded-lg p-4 dark:shadow-lg"
              />
              <h3 className="font-semibold mb-2">TaskTracker</h3>
              <p className="text-muted-foreground mb-4">
                Task Tracker is an AI-enabled mobile-first platform that
                provides task management, team coordination, and performance
                tracking for businesses.
              </p>
              <Link href={isAuthenticated ? "/products" : "/registration"}>
              <Button className="w-full bg-primary">Subscribe now →</Button>
              </Link>
            </div>

            <div className="bg-background rounded-lg p-6 shadow-sm">
              <img
                src="/assets/livlyt-logo.png"
                alt="Livlyt"
                className="w-full h-32 object-contain mb-4 dark:bg-gray-300 dark:rounded-lg p-4 dark:shadow-lg"
              />
              <h3 className="font-semibold mb-2">Livlyt</h3>
              <p className="text-muted-foreground mb-4">
                Livlyt is a technology management platform that provides device
                management and SaaS management solutions specifically designed
                for startups in the MENA region.
              </p>
                <Link href={isAuthenticated ? "/products" : "/registration"}>
                <Button className="w-full bg-primary">Subscribe now →</Button>
                </Link>
            </div>

            <div className="bg-background rounded-lg p-6 shadow-sm">
              <img
                src="/assets/crossv.svg"
                alt="CrossVal"
                className="w-full h-32 object-contain mb-4 dark:bg-gray-300 dark:rounded-lg p-4 dark:shadow-lg"
              />
              <h3 className="font-semibold mb-2">CrossVal</h3>
              <p className="text-muted-foreground mb-4">
                CrossVal is a fintech company offering solutions that automate
                financial reporting, cash flow management, and strategic
                insights for businesses.
              </p>
                <Link href={isAuthenticated ? "/products" : "/registration"}>
                <Button className="w-full bg-primary">Subscribe now →</Button>
                </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Renting Devices Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">
            Renting devices makes things easier
          </h2>

          <Tabs defaultValue="pay" className="w-full">
            {/* Mobile Card Design */}
            <TabsList className="block md:hidden mb-8 h-auto bg-transparent p-0">
              <div className="grid grid-cols-2 gap-3">
                <TabsTrigger
                  value="pay"
                  className="flex flex-col items-center p-4 rounded-xl bg-white dark:bg-gray-400 dark:text-white shadow-sm border-2 data-[state=active]:border-primary data-[state=active]:bg-purple-50 data-[state=inactive]:border-gray-200 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center mb-2">
                    <svg className="w-4 h-4 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                    </svg>
                  </div>
                  <span className="text-xs font-medium text-center leading-tight">Pay as you go</span>
                </TabsTrigger>
                
                <TabsTrigger
                  value="scale"
                  className="flex flex-col items-center p-4 rounded-xl bg-white dark:bg-gray-400 dark:text-white shadow-sm border-2 data-[state=active]:border-primary data-[state=active]:bg-purple-50 data-[state=inactive]:border-gray-200 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center mb-2">
                    <svg className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                  </div>
                  <span className="text-xs font-medium text-center leading-tight">Scale as you go</span>
                </TabsTrigger>
                
                <TabsTrigger
                  value="it"
                  className="flex flex-col items-center p-4 rounded-xl bg-white dark:bg-gray-400 dark:text-white shadow-sm border-2 data-[state=active]:border-primary data-[state=active]:bg-purple-50 data-[state=inactive]:border-gray-200 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center mb-2">
                    <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 0V17m0-10a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                  </div>
                  <span className="text-xs font-medium text-center leading-tight">IT Support</span>
                </TabsTrigger>
                
                <TabsTrigger
                  value="data"
                  className="flex flex-col items-center p-4 rounded-xl bg-white dark:bg-gray-400 dark:text-white shadow-sm border-2 data-[state=active]:border-primary data-[state=active]:bg-purple-50 data-[state=inactive]:border-gray-200 transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center mb-2">
                    <svg className="w-4 h-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                  <span className="text-xs font-medium text-center leading-tight">Data Privacy</span>
                </TabsTrigger>
              </div>
            </TabsList>

            {/* Desktop Design */}
            <TabsList className="hidden md:flex border-b mb-8 bg-transparent h-auto p-0 justify-center">
              <TabsTrigger
                value="pay"
                className="pb-4 px-6 text-base whitespace-nowrap bg-transparent border-0 rounded-none data-[state=active]:text-purple-600 data-[state=active]:border-b-2 data-[state=active]:border-purple-600 data-[state=active]:bg-transparent data-[state=inactive]:ttext-muted-foreground hover:text-purple-600 transition-colors"
              >
                Pay as you go
              </TabsTrigger>
              <TabsTrigger
                value="scale"
                className="pb-4 px-6 text-base whitespace-nowrap bg-transparent border-0 rounded-none data-[state=active]:text-purple-600 data-[state=active]:border-b-2 data-[state=active]:border-purple-600 data-[state=active]:bg-transparent data-[state=inactive]:text-muted-foreground hover:text-primary transition-colors"
              >
                Scale as you go
              </TabsTrigger>
              <TabsTrigger
                value="it"
                className="pb-4 px-6 text-base whitespace-nowrap bg-transparent border-0 rounded-none data-[state=active]:text-purple-600 data-[state=active]:border-b-2 data-[state=active]:border-purple-600 data-[state=active]:bg-transparent data-[state=inactive]:text-muted-foreground hover:text-purple-600 transition-colors"
              >
                IT Desk
              </TabsTrigger>
              <TabsTrigger
                value="data"
                className="pb-4 px-6 text-base whitespace-nowrap bg-transparent border-0 rounded-none data-[state=active]:text-purple-600 data-[state=active]:border-b-2 data-[state=active]:border-purple-600 data-[state=active]:bg-transparent data-[state=inactive]:text-muted-foreground hover:text-purple-600 transition-colors"
              >
                Data privacy
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pay" className="mt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="order-2 md:order-1">
                  <h3 className="text-xl sm:text-2xl font-semibold mb-4 leading-tight">
                    Flexible pay-as-you-go options, no upfront costs!
                  </h3>
                  <p className="text-muted-foreground mb-6 text-sm sm:text-base leading-relaxed">
                    Invest wisely in your business with our pay-as-you-go
                    flexibility option, getting devices when needed without
                    upfront costs.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                    <Link  href="/contact" >
                      <Button variant="outline" className="bg-primary text-white hover:text-muted px-4 py-2 rounded-lg font-medium transition-colors">Get in touch</Button>
                    </Link>
                    <Link href="/learn-more#pay">
                      <Button variant="outline" className="w-full sm:w-auto">Learn more</Button>
                    </Link>
                  </div>
                </div>
                <div className="order-1 md:order-2 relative">
                  <img
                    src="/assets/pay-as-you-go.svg"
                    alt="Pay as you go"
                    className="w-full h-auto max-w-md mx-auto"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="scale" className="mt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="order-2 md:order-1">
                  <h3 className="text-xl sm:text-2xl font-semibold mb-4 leading-tight">
                    Scale your device fleet as your business grows
                  </h3>
                  <p className="text-muted-foreground mb-6 text-sm sm:text-base leading-relaxed">
                    Add or reduce devices based on your business needs. Perfect
                    for seasonal businesses and growing startups.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                    <Link  href="/contact" >
                      <Button variant="outline" className="bg-primary text-white hover:text-muted px-4 py-2 rounded-lg font-medium transition-colors">Get in touch</Button>
                    </Link>
                    <Link href="/learn-more#scale">
                      <Button variant="outline" className="w-full sm:w-auto">Learn more</Button>
                    </Link>
                  </div>
                </div>
                <div className="order-1 md:order-2 relative">
                  <img
                    src="/assets/scale-as.svg"
                    alt="Scale as you go"
                    className="w-full h-auto max-w-md mx-auto"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="it" className="mt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="order-2 md:order-1">
                  <h3 className="text-xl sm:text-2xl font-semibold mb-4 leading-tight">
                    Dedicated IT support desk
                  </h3>
                  <p className="text-muted-foreground mb-6 text-sm sm:text-base leading-relaxed">
                    Get technical support whenever you need it. Our IT experts
                    are available to help with device setup and troubleshooting.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                    <Link  href="/contact" >
                      <Button variant="outline" className="bg-primary text-white hover:text-muted px-4 py-2 rounded-lg font-medium transition-colors">Get in touch</Button>
                    </Link>
                    <Link href="/learn-more#it">
                      <Button variant="outline" className="w-full sm:w-auto">Learn more</Button>
                    </Link>
                  </div>
                </div>
                <div className="order-1 md:order-2 relative">
                  <img
                    src="/assets/it-support.svg"
                    alt="IT Support"
                    className="w-full h-auto max-w-md mx-auto"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="data" className="mt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="order-2 md:order-1">
                  <h3 className="text-xl sm:text-2xl font-semibold mb-4 leading-tight">
                    Secure data handling
                  </h3>
                  <p className="text-muted-foreground mb-6 text-sm sm:text-base leading-relaxed">
                    Your data privacy is our priority. All devices are
                    thoroughly wiped and reset before redistribution.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                    <Link  href="/contact" >
                      <Button variant="outline" className="bg-primary text-white hover:text-muted px-4 py-2 rounded-lg font-medium transition-colors">Get in touch</Button>
                    </Link>
                    <Link href="/learn-more#data">
                      <Button variant="outline" className="w-full sm:w-auto">Learn more</Button>
                    </Link>
                  </div>
                </div>
                <div className="order-1 md:order-2 relative">
                  <img
                    src="/assets/data-policy.svg"
                    alt="Secure data policy"
                    className="w-full h-auto max-w-md mx-auto"
                  />
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </section>

      {/* Statistics Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4">
          <div className="relative">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <h2 className="text-3xl font-bold text-muted-foreground mb-4">
                  Big results for businesses of every size
                </h2>
                <p className="text-muted-foreground">
                  We've helped customers take their business to the next level.
                  From entrepreneurs and start-ups, to billion-dollar
                  organizations - people have found great ways to offload costs
                  and worries.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-purple-600 text-white p-6 rounded-lg">
                  <div className="text-4xl font-bold mb-2">500+</div>
                  <div className="text-sm">Devices are under subscription</div>
                </div>
                <div className="bg-blue-100 dark:bg-gray-50 dark:text-primary text-muted-foreground p-6 rounded-lg">
                  <div className="text-4xl font-bold mb-2">AED 1M</div>
                  <div className="text-sm">
                    Saved by customers by using devices on rent
                  </div>
                </div>
                <div className="bg-blue-50 dark:bg-accent text-muted-foreground p-6 rounded-lg">
                  <div className="text-4xl font-bold mb-2">80%</div>
                  <div className="text-sm">
                    repeat purchase from customers who have used us for at least
                    1 month
                  </div>
                </div>
                <div className="bg-blue-100 text-muted-foreground p-6 rounded-lg dark:text-accent">
                  <div className="text-4xl font-bold mb-2">40+</div>
                  <div className="text-sm">
                    Companies find value in Revent offerings & subscribe to us
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute inset-0 bg-[url('/assets/wave-pattern.svg')] bg-no-repeat bg-cover opacity-5 pointer-events-none"></div>
          </div>
        </div>
      </section>

      {/* Buying Devices is Expensive Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-muted-foreground mb-4">
              Buying devices is a bad expensive idea
            </h2>
            <p className="text-muted-foreground text-lg">
              Invest your money where you'll see growth, not in expenses
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Cash Flow Point */}
            <div className="text-center">
              <div className="mb-6 flex justify-center">
                <div className="relative">
                  <img
                    src="/assets/it-tile.svg"
                    alt="Scale as go"
                    className="w-medium h-auto"
                  />
                </div>
              </div>
              <h3 className="text-xl font-semibold mb-4 text-foreground">
                It ties up your cash, limiting flexibility
              </h3>
              <p className="text-muted-foreground">
                Small business have limited cash. Devices tie up cash that could
                be put into getting more customers or improving your services
              </p>
            </div>

            {/* Depreciation Point */}
            <div className="text-center">
              <div className="mb-6 flex justify-center">
                <div className="relative">
                  <img
                    src="/assets/the-value.svg"
                    alt="The value depreciates"
                    className="w-medium h-auto"
                  />
                </div>
              </div>
              <h3 className="text-xl font-semibold mb-4 text-foreground">
                The value depreciates over time
              </h3>
              <p className="text-muted-foreground">
                Unlike other investments that provide returns, devices lose
                value over time, costing you more in long-term
              </p>
            </div>

            {/* Repairs Point */}
            <div className="text-center">
              <div className="mb-6 flex justify-center">
                <div className="relative">
                  <img
                    src="/assets/no-downtime.svg"
                    alt="Repairs & Downtime"
                    className="w-medium h-auto"
                  />
                </div>
              </div>
              <h3 className="text-xl font-semibold mb-4 text-foreground">
                Repairs & Downtime add complexity
              </h3>
              <p className="text-muted-foreground">
                Buying devices is not a one-and-done. Repairs cost money, and
                any downtime means you lose productivity
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-16 bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 relative overflow-hidden dark:bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-foreground mb-4 dark:text-black">
              What our clients have to say
            </h2>
            <p className="text-muted-foreground dark:text-gray-600">
               Discover how our solutions have transformed businesses and built lasting partnerships. Here's what our clients have to say about their experiences with us.
            </p>
          </div>

          <div className="relative max-w-4xl mx-auto">
            <Carousel className="w-full" opts={{ align: "start", loop: true }}>
              <CarouselContent className="-ml-4">
                <CarouselItem className="pl-4 md:basis-1/2">
                  <div className="bg-background rounded-lg p-8 shadow-sm h-full">
                    <div className="flex items-center mb-4">
                      {Array(5)
                        .fill(0)
                        .map((_, i) => (
                          <svg
                            key={i}
                            className="w-5 h-5 text-yellow-400 fill-current"
                            viewBox="0 0 20 20"
                          >
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                          </svg>
                        ))}
                    </div>
                    <h3 className="text-xl font-semibold mb-2 text-foreground">
                      Sarah L.
                    </h3>
                    <p className="text-muted-foreground mb-4">
                      "Revent's corporate tech rentals helped us hire laptops
                      and smartphones affordably. Their subscription-based tech
                      service is flexible and perfect for growing businesses."
                    </p>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-foreground">Sarah L.</p>
                        <p className="text-sm text-muted-foreground">CEO, Clara</p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 bg-gray-200 rounded flex items-center justify-center text-xs text-muted-foreground">
                          logo
                        </div>
                        <span className="text-xs text-muted-foreground">
                          company logo
                        </span>
                      </div>
                    </div>
                  </div>
                </CarouselItem>

                <CarouselItem className="pl-4 md:basis-1/2">
                  <div className="bg-background rounded-lg p-8 shadow-sm h-full">
                    <div className="flex items-center mb-4">
                      {Array(5)
                        .fill(0)
                        .map((_, i) => (
                          <svg
                            key={i}
                            className="w-5 h-5 text-yellow-400 fill-current"
                            viewBox="0 0 20 20"
                          >
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                          </svg>
                        ))}
                    </div>
                    <h3 className="text-xl font-semibold mb-2 text-foreground">
                      Mark T.
                    </h3>
                    <p className="text-muted-foreground mb-4">
                      "The enterprise device leasing from Revent gave us top
                      devices without upfront costs. Their business electronics
                      rental options are reliable and cost-effective."
                    </p>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-foreground">Mark T.</p>
                        <p className="text-sm text-muted-foreground">
                          Marketing Manager
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 bg-gray-200 rounded flex items-center justify-center text-xs text-muted-foreground">
                          logo
                        </div>
                        <span className="text-xs text-muted-foreground">
                          company logo
                        </span>
                      </div>
                    </div>
                  </div>
                </CarouselItem>

                <CarouselItem className="pl-4 md:basis-1/2">
                  <div className="bg-background rounded-lg p-8 shadow-sm h-full">
                    <div className="flex items-center mb-4">
                      {Array(5)
                        .fill(0)
                        .map((_, i) => (
                          <svg
                            key={i}
                            className="w-5 h-5 text-yellow-400 fill-current"
                            viewBox="0 0 20 20"
                          >
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                          </svg>
                        ))}
                    </div>
                    <h3 className="text-xl font-semibold mb-2 text-foreground">
                      Emma K.
                    </h3>
                    <p className="text-muted-foreground mb-4">
                      "Revent transformed our IT infrastructure. Their flexible
                      rental terms and excellent customer support made scaling
                      our startup incredibly smooth."
                    </p>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-foreground">Emma K.</p>
                        <p className="text-sm text-muted-foreground">CTO, TechFlow</p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 bg-gray-200 rounded flex items-center justify-center text-xs text-muted-foreground">
                          logo
                        </div>
                        <span className="text-xs text-muted-foreground">
                          company logo
                        </span>
                      </div>
                    </div>
                  </div>
                </CarouselItem>
              </CarouselContent>

              <CarouselPrevious className="absolute -left-12 top-1/2 -translate-y-1/2 bg-purple-600 hover:bg-purple-700 text-white border-none" />
              <CarouselNext className="absolute -right-12 top-1/2 -translate-y-1/2 bg-purple-600 hover:bg-purple-700 text-white border-none" />
            </Carousel>
          </div>

          {/* Background decoration elements */}
          <div className="absolute top-10 left-10 w-24 h-24 bg-purple-200 rounded-lg opacity-30 transform rotate-12"></div>
          <div className="absolute bottom-10 right-10 w-32 h-32 bg-blue-200 rounded-lg opacity-30 transform -rotate-12"></div>
          <div className="absolute top-1/2 left-0 w-16 h-16 bg-pink-200 rounded-full opacity-40"></div>
          <div className="absolute bottom-20 left-1/3 w-20 h-20 bg-purple-300 rounded-lg opacity-25 transform rotate-45"></div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-muted-foreground mb-4">
              Frequently Asked Questions
            </h2>
            <p className="text-muted-foreground">
              Everything You Need to Know Before Buying
            </p>
          </div>

          <div className="max-w-4xl mx-auto">
            <Tabs defaultValue="general" className="w-full">
              <div className="flex justify-center mb-8">
                <TabsList className="grid w-full max-w-md grid-cols-4 bg-gray-100 dark:bg-primary rounded-lg p-1">
                  <TabsTrigger
                    value="general"
                    className="px-6 py-2 rounded-md text-sm font-medium data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=inactive]:text-muted-foreground"
                  >
                    General
                  </TabsTrigger>
                  <TabsTrigger
                    value="billing"
                    className="px-6 py-2 rounded-md text-sm font-medium data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=inactive]:text-muted-foreground"
                  >
                    Billing
                  </TabsTrigger>
                  <TabsTrigger
                    value="support"
                    className="px-6 py-2 rounded-md text-sm font-medium data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=inactive]:text-muted-foreground"
                  >
                    Support
                  </TabsTrigger>
                  <TabsTrigger
                    value="product"
                    className="px-6 py-2 rounded-md text-sm font-medium data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=inactive]:text-muted-foreground"
                  >
                    Product
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="general" className="mt-0">
                <div className="space-y-4">
                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          How long does a device rental project take?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          We deliver your chosen devices within 48 hours to any location in the UAE or KSA. Larger orders or custom configurations may take slightly longer, but our team will confirm exact timelines before you place your order.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-primary-200 rounded-lg">
                    <details className="group" open>
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          What factors affect the cost of device rental?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          Pricing depends on the type of device, the specifications you choose, the number of units, and the rental duration. Value-added services like virtual IT support or custom software installation may also impact cost.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          Do you provide ongoing support?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          Pricing depends on the type of device, the specifications you choose, the number of units, and the rental duration. Value-added services like virtual IT support or custom software installation may also impact cost.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          What is your device rental process?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          " It’s simple:

                              Select your devices and plan online.

                              Our team confirms your order and prepares your devices.

                              We deliver to your location in 48 hours.

                              You enjoy worry-free use with full maintenance and support.
                          "
                        </p>
                      </div>
                    </details>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="billing" className="mt-0">
                <div className="space-y-4">
                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          What payment methods do you accept?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          All payments have to be made using a credit card. For other payment methods, please reach out to us at care@revent.store. This is handled at a case-by-case basis,
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          Can I change my subscription plan?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          Absolutely. You can upgrade, downgrade, or extend your rental plan at any time. Just reach out to our customer success team, and we’ll adjust your plan with minimal downtime.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          Are there any hidden fees?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          No. Your rental price covers delivery, maintenance, and support. Any optional add-ons (such as custom software setups) will be clearly communicated before you confirm your order.
                        </p>
                      </div>
                    </details>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="support" className="mt-0">
                <div className="space-y-4">
                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          How can I contact customer support?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          You can reach us via phone or email. Our contact details are available on our website and in your rental agreement.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          What are your support hours?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          Our team is available Monday to Saturday, 9 AM to 6 PM (UAE time), with emergency assistance outside these hours for critical issues.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          Do you offer technical assistance?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          Our team is available Monday to Saturday, 9 AM to 6 PM (UAE time), with emergency assistance outside these hours for critical issues.
                        </p>
                      </div>
                    </details>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="product" className="mt-0">
                <div className="space-y-4">
                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          What types of devices do you offer?
                        </span>
                        <svg
                          className="w-5 h-5 text-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          We specialize in Windows laptops, MacBooks, iPhones, and Android smartphones, with configurations to suit everything from day-to-day business tasks to high-performance needs.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          Are the devices new or refurbished?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          We offer professionally refurbished devices. Each device is rigorously quality-checked, tested, and certified to deliver performance comparable to new — while also being more sustainable and cost-effective. For new devices, please reach out to us directly.
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="border border-gray-200 rounded-lg">
                    <details className="group">
                      <summary className="flex items-center justify-between p-6 cursor-pointer">
                        <span className="text-lg font-medium text-foreground">
                          Can I upgrade my device during the rental period?
                        </span>
                        <svg
                          className="w-5 h-5 text-muted-foreground group-open:rotate-45 transition-transform"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                          />
                        </svg>
                      </summary>
                      <div className="px-6 pb-6">
                        <p className="text-muted-foreground">
                          Yes. You can upgrade your device specs or switch models during your rental. Simply get in touch, and we’ll arrange a fast swap with minimal downtime.
                        </p>
                      </div>
                    </details>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </section>

      {/* About Us Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0">
            {/* Left Side - Images (50% width) */}
            <div className="relative h-[600px] bg-accent">
              {/* Main large image covering full height */}
              <div className="absolute inset-0 w-1/2 h-full">
                <img
                  src="/assets/meetmaind.svg"
                  alt="Office workspace"
                  className="w-full h-full object-fit rounded-xl"
                />
              </div>

              {/* Two smaller images on the right side, each taking 50% height */}
              <div className="absolute top-0 right-0 w-1/2 h-1/2 p-2">
                <img
                  src="/assets/rev-achive.svg"
                  alt="achivment revent"
                  className="w-full h-full object-fit rounded-xl"
                />
              </div>

              <div className="absolute bottom-0 right-0 w-1/2 h-1/2 p-2">
                <img
                  src="/assets/foursections.svg"
                  alt="Our Impact"
                  className="w-full h-full object-fit rounded-xl"
                />
              </div>
            </div>

            {/* Right Side - Content (50% width) */}
            <div className="flex flex-col justify-center px-8 lg:px-16 py-12">
              <h2 className="text-4xl font-bold text-foreground mb-6">
                About us
              </h2>

              <p className="text-lg text-muted-foreground leading-relaxed mb-6">
                Welcome to Revent, where innovation meets excellence. Our
                journey is driven by a commitment to delivering exceptional
                solutions and services that cater to the dynamic needs of
                businesses.
              </p>

              <p className="text-muted-foreground leading-relaxed mb-8">
                Revent, the largest portal for renewed devices, champions
                recommerce as a tool for environmental impact. By extending the
                life of electronics, we offer high-quality, affordable solutions
                while reducing e-waste and promoting sustainability.
              </p>
              <Link href="/about">
                <Button className="w-fit">Learn more about us</Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
      {/* Why Choose Us Section */}
      <section className="py-16 bg-gradient-to-r from-slate-800 to-slate-900 text-white relative overflow-hidden">
        {/* Background Image */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-800/90 to-slate-900/70"></div>
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1521737604893-d14cc237f11d?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80')",
          }}
        ></div>

        <div className="container mx-auto px-4 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Left Side - Content */}
            <div className="space-y-6">
              <h2 className="text-4xl font-bold mb-6">Why choose us?</h2>

              <p className="text-lg leading-relaxed opacity-90">
                At Business.revent.store you will find Tech Solutions for Every
                Business in Dubai, Abu Dhabi, and UAE. Whether you are a
                startup, a growing SME, or a large enterprise, Revent offers
                tailored tech solutions to meet your unique needs. Our device
                subscription services allow you to scale up or down as your
                business evolves, with options for affordable rentals across all
                device categories. Experience seamless business empowerment with
                our cutting-edge technology leasing solutions in Dubai and the
                UAE.
              </p>
            </div>

            {/* Right Side - Future 100 Logo/Text */}
            <div className="flex justify-center lg:justify-end">
              <div className="text-right">
                <div className="text-6xl font-bold opacity-20 mb-4">Future</div>
                <div className="text-8xl font-bold opacity-30">100</div>
                <div className="text-xl opacity-60 mt-2">من المس قبل</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Blog Section Preview */}
      <section className="py-12 bg-background">
        <div className="container mx-auto px-4">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-bold mb-4">
              {translate("latest.blog", "Latest Blog Posts")}
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              {translate("latest.des", "Stay updated with the latest trends and insights in the tech industry. Our blog covers a wide range of topics, from the latest smartphone releases to the best practices for managing your tech fleet.")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {isLoadingBlogPosts
              ? Array(3)
                  .fill(0)
                  .map((_, index) => (
                    <Card key={index} className="overflow-hidden">
                      <Skeleton className="h-48 w-full" />
                      <CardContent className="p-6">
                        <Skeleton className="h-4 w-16 mb-2" />
                        <Skeleton className="h-6 w-3/4 mb-3" />
                        <Skeleton className="h-4 w-full mb-4" />
                        <Skeleton className="h-4 w-1/4" />
                      </CardContent>
                    </Card>
                  ))
              : recentBlogPosts.map((post) => (
                  <Card
                    key={post.id}
                    className="bg-gray-50 rounded-lg overflow-hidden shadow-sm hover:shadow-md transition"
                  >
                    <img
                      src={post.imageUrl}
                      alt={post.title}
                      className="w-full h-48 object-cover"
                    />
                    <CardContent className="p-6">
                      <span className="text-xs text-muted-foreground">
                        {post.publishedDate
                          ? formatDate(post.publishedDate)
                          : "Draft"}
                      </span>
                      <h3 className="text-xl font-semibold mt-2 mb-3">
                        {post.title}
                      </h3>
                      <p className="text-muted-foreground mb-4">{post.excerpt}</p>
                      <Link
                        href={`/blog/${post.slug || post.id}`}
                        className="text-primary hover:text-blue-700 font-medium"
                      >
                        {translate("btn.readMore")}
                      </Link>
                    </CardContent>
                  </Card>
                ))}
          </div>

          {/* View All Blog Posts Button */}
          {recentBlogPosts.length > 0 && (
            <div className="text-center mt-8">
              <Link href="/blog">
                <Button variant="outline" size="lg">
                  {translate("view.all.blog", "View All Blog Posts")}
                  <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          )}
        </div>
      </section>
    </MainLayout>
  );
};

export default Home;