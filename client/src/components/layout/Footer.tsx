import { Link } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Facebook, Instagram, Youtube, Linkedin } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { useLanguage } from "@/hooks/useLanguage";

const Footer = () => {
  const settings = useSettings();
  const { translate } = useLanguage();

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    // Handle newsletter subscription
  };

  return (
    <footer className="bg-gradient-to-r from-[rgba(87,135,216,0.1)] to-[rgba(169,64,227,0.1)] text-muted-foreground py-12">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand section */}
          <div>
            {settings.logo ? (
              <img
                src={settings.logo}
                alt={settings.siteName}
                className="h-8 object-contain mb-4"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  e.currentTarget.onerror = null;
                }}
              />
            ) : (
              <h3 className="text-xl font-bold mb-4">{settings.siteName}</h3>
            )}
            <p className="text-muted-foreground mb-4">
              {settings.siteDescription}
            </p>
            <div className="flex space-x-4">
              <a
                href="https://www.facebook.com/revent.uae/"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                <Facebook className="h-6 w-6" />
              </a>
              <a
                href="https://www.linkedin.com/company/revent-fzco/"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                <Linkedin className="h-6 w-6" />
              </a>
              <a
                href="https://x.com/revent_arabia/"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://www.instagram.com/revent.uae/"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                <Instagram className="h-6 w-6" />
              </a>
              <a
                href="https://www.youtube.com/@revent"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                <Youtube className="h-6 w-6" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-semibold mb-4">
              {translate("footer.quick_links")}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("nav.home")}
                </Link>
              </li>
              <li>
                <Link
                  href="/products"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("nav.browse_phones")}
                </Link>
              </li>
              <li>
                <Link
                  href="/products"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("footer.rental_plans")}
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("nav.blog")}
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("nav.about_us", "About Us")}
                </Link>
              </li>
              <li>
                <Link
                  href="/sitemap"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("nav.sitemap", "Sitemap")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="font-semibold mb-4">
              {translate("footer.support")}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/contact"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("nav.contact_us", "Contact Us")}
                </Link>
              </li>
              <li>
                <Link
                  href="/faq"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("footer.faqs")}
                </Link>
              </li>
              <li>
                <Link
                  href="/terms-of-service"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("footer.shipping_policy")}
                </Link>
              </li>
              <li>
                <Link
                  href="/refund-policy"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("footer.return_policy")}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy-policy"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {translate("footer.privacy_policy")}
                </Link>
              </li>
            </ul>
          </div>
          {/* Categories */}
          <div>
            <h4 className="font-semibold mb-4">
              {translate("footer.categories", "Categories")}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/laptop-rental-dubai"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  target="_blank"
                  rel="noopener noreferrer"
                   >
                  {translate("footer.laptop_rental", "Laptop Rental")}
                   </Link>
                </li>
                <li>
                  <Link
                    href="/iphone-rental-in-dubai"
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    target="_blank"
                    rel="noopener noreferrer"
                     >
                    {translate("footer.iphone_rental", "iPhone Rental")}
                     </Link>
                  </li>
                  <li>
                     <Link
                       href="/ipad-rental-dubai"
                       className="text-muted-foreground hover:text-foreground transition-colors"
                        target="_blank"
                        rel="noopener noreferrer"
                        >
                       {translate("footer.ipad_rental", "iPad Rental")}
                        </Link>
                     </li>
                     <li>
                       <Link
                         href="/mac-on-rent-in-dubai"
                         className="text-muted-foreground hover:text-foreground transition-colors"
                         target="_blank"
                         rel="noopener noreferrer"
                          >
                         {translate("footer.mac_rental", "Mac Rental")}
                          </Link>
                       </li>
                       <li>
                         <Link
                           href="/tablets-on-rent-in-dubai"
                           className="text-muted-foreground hover:text-foreground transition-colors"
                            target="_blank"
                            rel="noopener noreferrer"
                             >
                           {translate("footer.tablet_rental", "Tablet Rental")}
                            </Link>
                         </li>
                          <li>
                             <Link
                               href="/mobile-on-rent"
                               className="text-muted-foreground hover:text-foreground transition-colors"
                                target="_blank"
                                rel="noopener noreferrer"
                                >
                               {translate("footer.mobile_rental", "Mobile Rental")}
                                </Link>
                             </li>
                      </ul>
                   </div>
                    
          {/* Newsletter */}
          {/* <div>
            <h4 className="font-semibold mb-4">
              {translate("footer.newsletter")}
            </h4>
            <p className="text-gray-400 mb-4">
              {translate("footer.newsletter_description")}
            </p>
            <form onSubmit={handleSubscribe} className="flex">
              <Input
                type="email"
                placeholder={translate("footer.your_email")}
                className="rounded-r-none focus:outline-none focus:ring-2 focus:ring-primary text-gray-900"
              />
              <Button type="submit" className="rounded-l-none">
                {translate("footer.subscribe")}
              </Button>
            </form>
          </div> */}
        </div>

        {/* Copyright */}
        <div className="border-t border-border mt-10 pt-6 text-center text-muted-foreground">
          <p>
            &copy; {new Date().getFullYear()} {useSettings().siteName}.{" "}
            {translate("footer.all_rights_reserved")}
          </p>
        </div>
      </div>
    </footer>
  );
};
export default Footer;
