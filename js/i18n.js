/**
 * THE PUSTAKALAYA — Bilingual Translation Module (English / नेपाली)
 * --------------------------------------------------------------------
 * Persists user language choice in `localStorage` (`pustakalaya_lang_v1`)
 * and applies authentic English/Nepali UI & content translations across
 * all public pages while preserving admin-added custom books.
 */

(() => {
  const STORAGE_KEY = "pustakalaya_lang_v1";
  const listeners = new Set();

  const UI = {
    en: {
      // Brand & Nav
      "site.subtitle": "Author Archive & Reading Room",
      "nav.home": "Home",
      "nav.bio": "Biography",
      "nav.achievements": "Achievements",
      "nav.books": "Books",
      "nav.featured": "Featured",
      "nav.readFeaturedBook": "Read Featured Book",
      "nav.login": "Login",
      "nav.signup": "Sign Up",
      "nav.logout": "Log Out",
      "nav.reader": "Reader",
      "nav.signedInAs": "Signed in as",
      "nav.skipBooks": "Skip to books",
      "nav.skipBio": "Skip to biography",
      "nav.skipAchievements": "Skip to achievements",

      // Hero
      "hero.exploreBooks": "Explore Books →",
      "hero.readBio": "Read Biography",
      "hero.archivalEdition": "Archival Edition",

      // Biography
      "bio.kicker": "Biography",

      // Achievements
      "achievements.heading": "Achievements & Honors",
      "achievements.pageLead": "Awards, honors, fellowships, and recognition managed from the admin dashboard.",
      "achievements.filterLabel": "Filter achievements by category",
      "achievements.catalogueLabel": "Achievements catalogue",
      "achievements.emptyTitle": "No achievements found",
      "achievements.emptyText": "There are currently no achievements in this category.",
      "achievements.filterAll": "All",

      // Home Library CTA
      "cta.heading": "Visit the Reading Room",
      "cta.text":
        "Explore the complete collection of published books with front-page covers and readable PDF editions on the library page.",
      "cta.btn": "Explore Books →",

      // Books Page
      "books.back": "← Back to Author Profile",
      "books.libraryLabel": "Complete Library",
      "books.heading": "Books & Reading Room",
      "books.lead":
        "Select any book title or front-page cover below to open its PDF edition right inside the reader.",
      "books.readOverlay": "Read PDF →",
      "books.readBtn": "Read PDF",
      "books.download": "Download",
      "books.pdfEdition": "PDF Edition",
      "books.emptyTitle": "No books found",
      "books.emptyText": "There are currently no books in this category.",
      "books.filterAll": "All",

      // PDF Reader Modal
      "reader.openTab": "Open in New Tab ↗",
      "reader.download": "Download PDF",
      "reader.trouble": "Having trouble previewing the PDF inline?",
      "reader.openDirect": "Open the PDF directly in a new tab",
      "reader.orDownload": "or download it above.",

      // Login Page
      "login.eyebrow": "Reader Sign In",
      "login.title": "Welcome Back",
      "login.subtitle":
        "Sign in to access your reader account and explore the reading room.",
      "login.email": "Email Address",
      "login.password": "Password",
      "login.emailPlaceholder": "you@example.com",
      "login.passwordPlaceholder": "Enter your password",
      "login.resetLink": "Reset password",
      "login.forgotLink": "Forgot password?",
      "login.submit": "Sign In",
      "login.newReader": "New reader?",
      "login.createLink": "Create a free account",
      "login.backProfile": "← Back to Author Profile",
      "login.alreadyIn": "You are already signed in as",
      "login.welcomeBack": "Welcome back",
      "login.redirecting": "Redirecting…",

      // Sign Up Page
      "signup.eyebrow": "New Reader Account",
      "signup.title": "Create Account",
      "signup.subtitle":
        "Register with your email to join The Pustakalaya reading room.",
      "signup.name": "Full Name",
      "signup.namePlaceholder": "Your full name",
      "signup.email": "Email Address",
      "signup.password": "Password",
      "signup.passwordPlaceholder": "Minimum 6 characters",
      "signup.confirm": "Confirm Password",
      "signup.confirmPlaceholder": "Re-enter your password",
      "signup.submit": "Create Account",
      "signup.alreadyHave": "Already have an account?",
      "signup.signInLink": "Sign in here",
      "signup.mismatch": "Passwords do not match.",
      "signup.created": "Account created! Welcome,",

      // Logout Page
      "logout.eyebrow": "Sign Out",
      "logout.confirmTitle": "Ready to Leave?",
      "logout.confirmText":
        "You are currently signed in. Confirm below to end your session safely.",
      "logout.confirmBtn": "Log Out Now",
      "logout.stayBtn": "Stay Signed In",
      "logout.doneEyebrow": "Session Ended",
      "logout.doneTitle": "You’re Signed Out",
      "logout.doneText":
        "Thank you for visiting The Pustakalaya. You can sign back in anytime or keep browsing the public library.",
      "logout.signInAgain": "Sign In Again",
      "logout.returnHome": "Return Home",

      // Recover Page
      "recover.eyebrow": "Account Recovery",
      "recover.title": "Recover Your Account",
      "recover.subtitle":
        "Verify your registered email address to reset your password, or change it directly if you know your current password.",
      "recover.step1": "Registered Mail",
      "recover.step2": "Verify & Reset",
      "recover.step3": "Done",
      "recover.tabForgot": "Forgot Password",
      "recover.tabChange": "Reset With Password",
      "recover.regEmail": "Registered Email Address",
      "recover.regEmailShort": "Registered Email",
      "recover.regEmailPlaceholder": "Enter your registered email",
      "recover.sendCode": "Send Recovery Code →",
      "recover.changeBtn": "Change",
      "recover.codeLabel": "6-Digit Verification Code",
      "recover.codePlaceholder": "Enter 6-digit code",
      "recover.newPw": "New Password",
      "recover.confirmNewPw": "Confirm New Password",
      "recover.reenterNewPw": "Re-enter new password",
      "recover.resetSubmit": "Reset Password",
      "recover.didntReceive": "Didn’t receive it?",
      "recover.resend": "Resend code",
      "recover.doneBadge": "✓ Recovered",
      "recover.doneTitle": "Password Updated",
      "recover.doneText":
        "Your password has been reset successfully. You can now sign in with your new password.",
      "recover.returnLogin": "Return to Login →",
      "recover.currentPw": "Current Password",
      "recover.currentPwPlaceholder": "Enter current password",
      "recover.updateSubmit": "Update Password",
      "recover.backLogin": "← Back to Login",
      "recover.signInFirst":
        "Please sign in first to reset your password using your current password.",
      "recover.updated": "Your password has been updated successfully.",

      // Footer
      "footer.rights": "All rights reserved.",
      "footer.backTop": "Back to top ↑",
      "footer.browseBooks": "Browse Books →",
      "footer.backLogin": "Back to Login →",
      "footer.note":
        "Placeholder sample content. Edit js/data.js to add your own biography, achievements, cover images, and PDF books.",

      // Social
      "social.Email": "Email",
      "social.Goodreads": "Goodreads",
      "social.Press Kit": "Press Kit",

      // Categories
      "cat.Novel": "Novel",
      "cat.Short Stories": "Short Stories",
      "cat.Essays": "Essays",
      "cat.Poetry": "Poetry",
      "cat.History": "History",
      "cat.Memoir": "Memoir",
      "cat.Travel": "Travel",

      // Languages
      "lang.English": "English",
      "lang.Nepali": "Nepali",

      // Password toggle aria
      "pw.show": "Show password",
      "pw.hide": "Hide password",

      // Title prefixes
      "title.books": "Books & Reading Room",
      "title.achievements": "Achievements & Honors",
      "title.login": "Login",
      "title.signup": "Sign Up",
      "title.logout": "Signed Out",
      "title.recover": "Account Recovery",
    },

    ne: {
      // Brand & Nav
      "site.subtitle": "लेखक अभिलेखालय तथा वाचन कक्ष",
      "nav.home": "गृहपृष्ठ",
      "nav.bio": "जीवनी",
      "nav.achievements": "उपलब्धिहरू",
      "nav.books": "पुस्तकहरू",
      "nav.featured": "विशेष पुस्तक",
      "nav.readFeaturedBook": "विशेष पुस्तक पढ्नुहोस्",
      "nav.login": "लग-इन",
      "nav.signup": "दर्ता गर्नुहोस्",
      "nav.logout": "लग-आउट",
      "nav.reader": "पाठक",
      "nav.signedInAs": "लग-इन गरिएको:",
      "nav.skipBooks": "पुस्तकहरूमा जानुहोस्",
      "nav.skipBio": "जीवनीमा जानुहोस्",
      "nav.skipAchievements": "उपलब्धिहरूमा जानुहोस्",

      // Hero
      "hero.exploreBooks": "पुस्तकहरू हेर्नुहोस् →",
      "hero.readBio": "जीवनी पढ्नुहोस्",
      "hero.archivalEdition": "अभिलेख संस्करण",

      // Biography
      "bio.kicker": "जीवनी",

      // Achievements
      "achievements.heading": "उपलब्धि तथा सम्मानहरू",
      "achievements.pageLead": "प्रशासनिक ड्यासबोर्डबाट व्यवस्थापन गरिएका पुरस्कार, सम्मान, फेलोशिप तथा उपलब्धिहरू।",
      "achievements.filterLabel": "विधाअनुसार उपलब्धि छान्नुहोस्",
      "achievements.catalogueLabel": "उपलब्धिहरूको सूची",
      "achievements.emptyTitle": "कुनै उपलब्धि भेटिएन",
      "achievements.emptyText": "यस विधामा हाल कुनै उपलब्धि उपलब्ध छैन।",
      "achievements.filterAll": "सबै",

      // Home Library CTA
      "cta.heading": "वाचन कक्ष भ्रमण गर्नुहोस्",
      "cta.text":
        "प्रकाशित पुस्तकहरूको आवरण चित्र र यहीँ पढ्न मिल्ने PDF संस्करणहरू पुस्तकालय पृष्ठमा हेर्नुहोस्।",
      "cta.btn": "पुस्तकहरू हेर्नुहोस् →",

      // Books Page
      "books.back": "← लेखक प्रोफाइलमा फर्कनुहोस्",
      "books.libraryLabel": "संपूर्ण पुस्तकालय",
      "books.heading": "पुस्तकहरू तथा वाचन कक्ष",
      "books.lead":
        "कुनै पनि पुस्तकको शीर्षक वा आवरण चित्रमा क्लिक गरेर त्यसको PDF संस्करण यहीँ पढ्नुहोस्।",
      "books.readOverlay": "PDF पढ्नुहोस् →",
      "books.readBtn": "PDF पढ्नुहोस्",
      "books.download": "डाउनलोड",
      "books.pdfEdition": "PDF संस्करण",
      "books.emptyTitle": "कुनै पुस्तक भेटिएन",
      "books.emptyText": "यस विधामा हाल कुनै पनि पुस्तक उपलब्ध छैन।",
      "books.filterAll": "सबै",

      // PDF Reader Modal
      "reader.openTab": "नयाँ ट्याबमा खोल्नुहोस् ↗",
      "reader.download": "PDF डाउनलोड",
      "reader.trouble": "PDF यहीँ हेर्न समस्या भइरहेको छ?",
      "reader.openDirect": "PDF सीधा नयाँ ट्याबमा खोल्नुहोस्",
      "reader.orDownload": "वा माथिबाट डाउनलोड गर्नुहोस्।",

      // Login Page
      "login.eyebrow": "पाठक लग-इन",
      "login.title": "फेरि स्वागत छ",
      "login.subtitle":
        "आफ्नो पाठक खातामा प्रवेश गरी वाचन कक्षका पुस्तकहरू अध्ययन गर्नुहोस्।",
      "login.email": "इमेल ठेगाना",
      "login.password": "पासवर्ड",
      "login.emailPlaceholder": "तपाईंको इमेल लेख्नुहोस्",
      "login.passwordPlaceholder": "आफ्नो पासवर्ड लेख्नुहोस्",
      "login.resetLink": "पासवर्ड रिसेट",
      "login.forgotLink": "पासवर्ड बिर्सनुभयो?",
      "login.submit": "लग-इन गर्नुहोस्",
      "login.newReader": "नयाँ पाठक हुनुहुन्छ?",
      "login.createLink": "निःशुल्क खाता बनाउनुहोस्",
      "login.backProfile": "← लेखक प्रोफाइलमा फर्कनुहोस्",
      "login.alreadyIn": "तपाईं पहिले नै लग-इन हुनुहुन्छ:",
      "login.welcomeBack": "फेरि स्वागत छ",
      "login.redirecting": "अर्को पृष्ठमा जाँदैछ…",

      // Sign Up Page
      "signup.eyebrow": "नयाँ पाठक खाता",
      "signup.title": "खाता बनाउनुहोस्",
      "signup.subtitle":
        "पुस्तकालय वाचन कक्षमा जोडिन आफ्नो इमेलमार्फत दर्ता गर्नुहोस्।",
      "signup.name": "पूरा नाम",
      "signup.namePlaceholder": "आफ्नो पूरा नाम लेख्नुहोस्",
      "signup.email": "इमेल ठेगाना",
      "signup.password": "पासवर्ड",
      "signup.passwordPlaceholder": "कम्तीमा ६ अक्षर",
      "signup.confirm": "पासवर्ड पुष्टि गर्नुहोस्",
      "signup.confirmPlaceholder": "पासवर्ड फेरि लेख्नुहोस्",
      "signup.submit": "खाता बनाउनुहोस्",
      "signup.alreadyHave": "पहिले नै खाता छ?",
      "signup.signInLink": "यहाँ लग-इन गर्नुहोस्",
      "signup.mismatch": "पासवर्डहरू मिलेनन्।",
      "signup.created": "खाता सफलतापूर्वक बन्यो! स्वागत छ,",

      // Logout Page
      "logout.eyebrow": "लग-आउट",
      "logout.confirmTitle": "बाहिरिन चाहनुहुन्छ?",
      "logout.confirmText":
        "तपाईं हाल लग-इन हुनुहुन्छ। सुरक्षित रूपमा सत्र अन्त्य गर्न तल पुष्टि गर्नुहोस्।",
      "logout.confirmBtn": "अहिले लग-आउट गर्नुहोस्",
      "logout.stayBtn": "लग-इनमै रहनुहोस्",
      "logout.doneEyebrow": "सत्र समाप्त",
      "logout.doneTitle": "तपाईं लग-आउट हुनुभयो",
      "logout.doneText":
        "पुस्तकालय भ्रमण गर्नुभएकोमा धन्यवाद। तपाईं जुनसुकै बेला फेरि लग-इन गर्न वा सार्वजनिक पुस्तकहरू पढ्न सक्नुहुन्छ।",
      "logout.signInAgain": "फेरि लग-इन गर्नुहोस्",
      "logout.returnHome": "गृहपृष्ठमा फर्कनुहोस्",

      // Recover Page
      "recover.eyebrow": "खाता पुनप्राप्ति",
      "recover.title": "खाता पुनप्राप्त गर्नुहोस्",
      "recover.subtitle":
        "आफ्नो दर्ता गरिएको इमेल प्रमाणित गरी पासवर्ड रिसेट गर्नुहोस्, वा हालको पासवर्ड थाहा भए सीधा परिवर्तन गर्नुहोस्।",
      "recover.step1": "दर्ता गरिएको इमेल",
      "recover.step2": "प्रमाणित र रिसेट",
      "recover.step3": "सम्पन्न",
      "recover.tabForgot": "पासवर्ड बिर्सिएँ",
      "recover.tabChange": "पासवर्डमार्फत रिसेट",
      "recover.regEmail": "दर्ता गरिएको इमेल ठेगाना",
      "recover.regEmailShort": "दर्ता गरिएको इमेल",
      "recover.regEmailPlaceholder": "दर्ता गरिएको इमेल लेख्नुहोस्",
      "recover.sendCode": "रिकभरी कोड पठाउनुहोस् →",
      "recover.changeBtn": "बदल्नुहोस्",
      "recover.codeLabel": "६-अङ्कको प्रमाणीकरण कोड",
      "recover.codePlaceholder": "६-अङ्कको कोड लेख्नुहोस्",
      "recover.newPw": "नयाँ पासवर्ड",
      "recover.confirmNewPw": "नयाँ पासवर्ड पुष्टि गर्नुहोस्",
      "recover.reenterNewPw": "नयाँ पासवर्ड फेरि लेख्नुहोस्",
      "recover.resetSubmit": "पासवर्ड रिसेट गर्नुहोस्",
      "recover.didntReceive": "कोड प्राप्त भएन?",
      "recover.resend": "फेरि पठाउनुहोस्",
      "recover.doneBadge": "✓ पुनप्राप्त भयो",
      "recover.doneTitle": "पासवर्ड परिवर्तन भयो",
      "recover.doneText":
        "तपाईंको पासवर्ड सफलतापूर्वक रिसेट भएको छ। अब नयाँ पासवर्डमार्फत लग-इन गर्न सक्नुहुन्छ।",
      "recover.returnLogin": "लग-इनमा फर्कनुहोस् →",
      "recover.currentPw": "हालको पासवर्ड",
      "recover.currentPwPlaceholder": "हालको पासवर्ड लेख्नुहोस्",
      "recover.updateSubmit": "पासवर्ड अपडेट गर्नुहोस्",
      "recover.backLogin": "← लग-इनमा फर्कनुहोस्",
      "recover.signInFirst":
        "हालको पासवर्डमार्फत परिवर्तन गर्न कृपया पहिले लग-इन गर्नुहोस्।",
      "recover.updated": "तपाईंको पासवर्ड सफलतापूर्वक अपडेट भयो।",

      // Footer
      "footer.rights": "सर्वाधिकार सुरक्षित।",
      "footer.backTop": "माथि जानुहोस् ↑",
      "footer.browseBooks": "पुस्तकहरू हेर्नुहोस् →",
      "footer.backLogin": "लग-इनमा फर्कनुहोस् →",
      "footer.note":
        "नमुना सामग्री मात्र। वास्तविक जीवनी, उपलब्धि, आवरण चित्र र PDF पुस्तक राख्न js/data.js सम्पादन गर्नुहोस्।",

      // Social
      "social.Email": "इमेल",
      "social.Goodreads": "गुडरिड्स",
      "social.Press Kit": "प्रेस किट",

      // Categories
      "cat.Novel": "उपन्यास",
      "cat.Short Stories": "कथा संग्रह",
      "cat.Essays": "निबन्ध",
      "cat.Poetry": "कविता",
      "cat.History": "इतिहास",
      "cat.Memoir": "संस्मरण",
      "cat.Travel": "यात्रा वृत्तान्त",

      // Languages
      "lang.English": "अंग्रेजी",
      "lang.Nepali": "नेपाली",

      // Password toggle aria
      "pw.show": "पासवर्ड देखाउनुहोस्",
      "pw.hide": "पासवर्ड लुकाउनुहोस्",

      // Title prefixes
      "title.books": "पुस्तकहरू तथा वाचन कक्ष",
      "title.achievements": "उपलब्धि तथा सम्मानहरू",
      "title.login": "लग-इन",
      "title.signup": "दर्ता गर्नुहोस्",
      "title.logout": "लग-आउट",
      "title.recover": "खाता पुनप्राप्ति",
    },
  };

  // Nepali translations for the starter author content in js/data.js
  const AUTHOR_NE = {
    brand: "प्रा. डा. जगत् प्रसाद उपाध्याय",
    name: "प्रा. डा. जगत् प्रसाद उपाध्याय (जगत् उपाध्याय 'प्रेक्षित')",
    birthplace: "भैरवी गाउँपालिका–३, लम्जी, (साबिक बडलम्जी गा.वि.स.–६),दुल्लु, दैलख",
    tagline: "कवि, निबन्धकार, साहित्यिक समालोचक, संस्कृतविद्, अनुसन्धानकर्ता",
    location: "बुढानिलकण्ठ नगरपालिका–१२, आदर्शनगर, कापन, काठमाडौं, नेपाल",
    portraitAlt:"प्रा. डा. जगत् प्रसाद उपाध्याय ",
    shortBio:
      "प्रा. डा. जगत् प्रसाद उपाध्याय 'प्रेक्षित' नेपाली साहित्यका विशिष्ट स्रष्टा, कवि, साहित्यिक समालोचक तथा संस्कृतविद् हुनुहुन्छ। उहाँको साहित्यिक तथा प्राज्ञिक योगदान साहित्य, दर्शन, भाषा, शिक्षा र सांस्कृतिक अध्ययनका विविध क्षेत्रमा फैलिएको छ। अध्यापन, शैक्षिक अनुसन्धान, साहित्य सिर्जना तथा संस्थागत नेतृत्वमा दशकौँको अनुभव हासिल गर्नुभएका उहाँले नेपालको बौद्धिक तथा साहित्यिक क्षेत्रमा महत्त्वपूर्ण योगदान पुर्‍याउनुभएको छ।",
    extendedBio: [
     "उहाँका साहित्यिक कृतिहरूमा कविता सङ्ग्रह, निबन्ध, समालोचना, दार्शनिक अध्ययन, यात्रा साहित्य तथा बालसाहित्य समावेश छन्। उहाँले नेपाल संस्कृत विश्वविद्यालय र नेपाल प्रज्ञा–प्रतिष्ठानलगायतका संस्थाहरूमा महत्त्वपूर्ण शैक्षिक तथा प्रशासनिक जिम्मेवारीसमेत निर्वाह गर्नुभएको छ।",
     "हाल काठमाडौँ, नेपालमा रहनुभएका उहाँ साहित्यिक अध्ययन, अनुसन्धान, शिक्षा तथा नेपाली भाषा र संस्कृतिको संरक्षण एवं प्रवर्द्धनमा निरन्तर योगदान दिँदै आउनुभएको छ। उहाँका प्रकाशित कृति र प्राज्ञिक योगदानले ज्ञान, साहित्य तथा बौद्धिक अन्वेषणप्रतिको उहाँको आजीवन समर्पणलाई प्रतिबिम्बित गर्दछन्।"
    ],
    statsLabels: ["प्रकाशित पुस्तक", "भाषामा अनुवाद", "वर्षको लेखन", "साहित्यिक सम्मान"],
    quote: {
      text: "पुस्तकालय केवल कथाहरू सुरक्षित राख्ने ठाउँ मात्र होइन; यो शान्त आवाजहरूले फेरि सुनिने प्रतीक्षा गर्ने थलो हो।",
      source: "लेकबाट चिठीहरू बाट",
    },

    achievements: [
      {
        year: "2024",
        category: "पुरस्कार",
        title: "हिमाली साहित्य पुरस्कार — आख्यान",
        organization: "काठमाडौं बुक गिल्ड",
        description:
          "‘उपत्यकाका प्रतिध्वनिहरू’ उपन्यासका लागि पुरस्कृत — संयत भाषा र बदलिँदो पहाडी सहरको जीवन्त चित्रणका लागि प्रशंसित।",
      },
      {
        year: "2022",
        category: "फेलोशिप",
        title: "आख्यानात्मक इतिहासमा अतिथि फेलो",
        organization: "साउथ एसियन लेटर्स इन्स्टिच्युट",
        description:
          "२०औं शताब्दीको सुरुवाती हुलाक मार्ग र क्षेत्रीय डायरीहरूको अनुसन्धान गर्दै छ महिनाको अभिलेखीय निवास सम्पन्न।",
      },
      {
        year: "2021",
        category: "सर्टलिस्ट",
        title: "इस्टर्न होराइजन लघु कथा पुरस्कार",
        organization: "कलकत्ता लिटरेरी रिभ्यू",
        description:
          "वर्षायामका बाह्रवटा अन्तरसम्बन्धित कथाहरूको संग्रह ‘सन्ध्याका लालटिनहरू’ सर्टलिस्टमा पर्न सफल।",
      },
      {
        year: "2019",
        category: "सम्मान",
        title: "वर्षको उत्कृष्ट निबन्ध संग्रह",
        organization: "सबकन्टिनेन्ट रिडर्स सर्कल",
        description:
          "‘लेकबाट चिठीहरू’ उत्कृष्ट गैर-आख्यान घोषित भई तीन विश्वविद्यालयका साहित्यिक पाठ्यक्रममा समावेश।",
      },
      {
        year: "2017",
        category: "अनुवाद",
        title: "बाह्र भाषामा अन्तर्राष्ट्रिय संस्करण",
        organization: "मेरिडियन प्रेस कलेक्टिभ",
        description:
          "‘शान्त अभिलेखविद्’ अंग्रेजी, नेपाली, हिन्दी, फ्रेन्च र जापानीलगायत भाषामा १ लाखभन्दा बढी प्रति मुद्रित।",
      },
      {
        year: "2015",
        category: "अनुदान",
        title: "राष्ट्रिय नवोदित लेखक अनुदान",
        organization: "आर्ट्स एन्ड हेरिटेज फाउन्डेसन",
        description:
          "पाण्डुलिपि अनुसन्धान र स्वतन्त्र अभिलेख संरक्षणका लागि प्राप्त पहिलो प्रमुख अनुदान।",
      },
    ],
    books: {

    },
  };

  function getLang() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === "ne" ? "ne" : "en";
    } catch {
      return "en";
    }
  }

  function applyDocumentLang(lang) {
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;
  }

  function setLang(lang) {
    const next = lang === "ne" ? "ne" : "en";
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    applyDocumentLang(next);
    listeners.forEach((fn) => fn(next));
  }

  function t(key, fallback) {
    const lang = getLang();
    if (UI[lang] && Object.prototype.hasOwnProperty.call(UI[lang], key)) {
      return UI[lang][key];
    }
    if (UI.en && Object.prototype.hasOwnProperty.call(UI.en, key)) {
      return UI.en[key];
    }
    return fallback !== undefined ? fallback : key;
  }

  function translateCategory(cat) {
    if (!cat) return "";
    return t(`cat.${cat}`, cat);
  }

  function translateLanguage(langLabel) {
    if (!langLabel) return "";
    return t(`lang.${langLabel}`, langLabel);
  }

  function getAuthorView(defaultData) {
    const lang = getLang();
    if (lang !== "ne") {
      return {
        brand: defaultData.site.brand,
        subtitle: t("site.subtitle", defaultData.site.subtitle),
        footerNote: t("footer.note", defaultData.site.footerNote),
        author: defaultData.author,
        achievements: defaultData.achievements,
      };
    }
    return {
      brand: AUTHOR_NE.brand,
      subtitle: t("site.subtitle"),
      footerNote: t("footer.note"),
      author: {
        ...defaultData.author,
        name: AUTHOR_NE.name,
        tagline: AUTHOR_NE.tagline,
        location: AUTHOR_NE.location,
        heroLead: AUTHOR_NE.heroLead,
        shortBio: AUTHOR_NE.shortBio,
        extendedBio: AUTHOR_NE.extendedBio,
        quote: AUTHOR_NE.quote,
        stats: (defaultData.author.stats || []).map((s, idx) => ({
          ...s,
          label: AUTHOR_NE.statsLabels[idx] || s.label,
        })),
      },
      achievements: AUTHOR_NE.achievements,
    };
  }

  function localizeBook(book) {
    if (getLang() !== "ne" || !book) return book;
    const ne = AUTHOR_NE.books[book.id];
    if (!ne) return book; // Keep custom admin-added books as entered
    return {
      ...book,
      title: ne.title,
      subtitle: ne.subtitle,
      summary: ne.summary,
    };
  }

  function applyStaticAttributes() {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n, el.textContent);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder, el.placeholder);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.dataset.i18nAria, el.getAttribute("aria-label") || ""));
    });
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Initialize language attribute immediately
  applyDocumentLang(getLang());

  window.PustakalayaI18n = {
    getLang,
    setLang,
    t,
    translateCategory,
    translateLanguage,
    getAuthorView,
    localizeBook,
    applyStaticAttributes,
    onChange,
  };
})();
