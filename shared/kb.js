// SAFENET offline knowledge base: multilingual emergency guidance.
// Shared by the server assistant and the browser (so the AI Assistant and
// Safety Centre keep working with no network connection).
//
// Content is general public-safety guidance. It is NOT a substitute for
// instructions from local authorities or emergency services.

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'bn', label: 'বাংলা' },
];

export const HELPLINES = [
  { number: '112', labels: { en: 'All emergencies (national)', hi: 'सभी आपात स्थितियाँ (राष्ट्रीय)', ta: 'அனைத்து அவசரநிலைகள் (தேசிய)', bn: 'সব জরুরি অবস্থা (জাতীয়)' }, tel: '112' },
  { number: '108', labels: { en: 'Ambulance', hi: 'एम्बुलेंस', ta: 'ஆம்புலன்ஸ்', bn: 'অ্যাম্বুলেন্স' }, tel: '108' },
  { number: '101', labels: { en: 'Fire service', hi: 'अग्निशमन सेवा', ta: 'தீயணைப்பு', bn: 'দমকল' }, tel: '101' },
  { number: '100', labels: { en: 'Police', hi: 'पुलिस', ta: 'காவல்துறை', bn: 'পুলিশ' }, tel: '100' },
  { number: '1078', labels: { en: 'Disaster / flood control', hi: 'आपदा / बाढ़ नियंत्रण', ta: 'பேரிடர் / வெள்ளக் கட்டுப்பாடு', bn: 'দুর্যোগ / বন্যা নিয়ন্ত্রণ' }, tel: '1078' },
  { number: '1091', labels: { en: 'Women helpline', hi: 'महिला हेल्पलाइन', ta: 'மகளிர் உதவி எண்', bn: 'মহিলা হেল্পলাইন' }, tel: '1091' },
  { number: '1098', labels: { en: 'Child helpline', hi: 'चाइल्ड हेल्पलाइन', ta: 'குழந்தைகள் உதவி எண்', bn: 'শিশু হেল্পলাইন' }, tel: '1098' },
];

export const HAZARDS = {
  flood: {
    icon: '🌊',
    title: { en: 'Flood', hi: 'बाढ़', ta: 'வெள்ளம்', bn: 'বন্যা' },
    summary: {
      en: 'Move to higher ground early. Never walk or drive through moving water.',
      hi: 'पानी बढ़ने से पहले ऊँची जगह जाएँ। बहते पानी में कभी न चलें और न गाड़ी चलाएँ।',
      ta: 'தண்ணீர் உயரும் முன் உயரமான இடத்திற்கு விரைவாக செல்லுங்கள். ஓடும் நீரில் ஒருபோதும் நடக்கவோ வாகனம் ஓட்டவோ வேண்டாம்.',
      bn: 'জল বাড়ার আগেই উঁচু জায়গায় যান। চলমান জলে কখনও হাঁটবেন বা গাড়ি চালাবেন না।',
    },
    do: {
      en: [
        'Move to higher ground as soon as water starts rising.',
        'Switch off electricity and gas before leaving.',
        'Keep drinking water, documents and medicines in a waterproof bag.',
        'Follow district administration instructions and verified SAFENET alerts.',
      ],
      hi: [
        'पानी बढ़ना शुरू होते ही ऊँची जगह पहुँचें।',
        'निकलने से पहले बिजली और गैस बंद करें।',
        'पीने का पानी, दस्तावेज़ और दवाइयाँ वॉटरप्रूफ़ बैग में रखें।',
        'ज़िला प्रशासन के निर्देश और SAFENET के सत्यापित अलर्ट मानें।',
      ],
      ta: [
        'தண்ணீர் உயரத் தொடங்கியதும் உயரமான இடத்திற்கு செல்லுங்கள்.',
        'வெளியேறும் முன் மின்சாரம், எரிவாயுவை அணைக்கவும்.',
        'குடிநீர், ஆவணங்கள், மருந்துகளை நீர் புகாத பையில் வைத்திருங்கள்.',
        'மாவட்ட நிர்வாகத்தின் அறிவுறுத்தல்களையும் SAFENET சரிபார்க்கப்பட்ட எச்சரிக்கைகளையும் பின்பற்றுங்கள்.',
      ],
      bn: [
        'জল বাড়া শুরু হলেই দ্রুত উঁচু জায়গায় যান।',
        'বেরোনোর আগে বিদ্যুৎ ও গ্যাস বন্ধ করুন।',
        'খাবার জল, নথিপত্র ও ওষুধ জলনিরোধক ব্যাগে রাখুন।',
        'জেলা প্রশাসনের নির্দেশ ও SAFENET-এর যাচাই করা সতর্কতা মানুন।',
      ],
    },
    dont: {
      en: [
        'Do not walk, swim or drive through flood water — 15 cm of moving water can knock you over.',
        'Do not enter flooded basements or underpasses.',
        'Do not trust unverified messages; check TruthGuard-verified reports before sharing.',
      ],
      hi: [
        'बहते पानी में न चलें, न तैरें, न गाड़ी चलाएँ — 15 सेमी बहता पानी भी गिरा सकता है।',
        'बाढ़ से भरे तहखाने या अंडरपास में न जाएँ।',
        'बिना सत्यापन वाले संदेशों पर भरोसा न करें; साझा करने से पहले TruthGuard से सत्यापित रिपोर्ट देखें।',
      ],
      ta: [
        'ஓடும் வெள்ள நீரில் நடக்கவோ, நீந்தவோ, வாகனம் ஓட்டவோ வேண்டாம் — 15 செ.மீ நீரே உங்களை அடித்துச் செல்லும்.',
        'வெள்ளம் நிரம்பிய அடித்தளம், சுரங்கப்பாதைகளில் நுழைய வேண்டாம்.',
        'சரிபார்க்கப்படாத செய்திகளை நம்ப வேண்டாம்; பகிரும் முன் TruthGuard சரிபார்த்த தகவலைப் பாருங்கள்.',
      ],
      bn: [
        'চলমান জলে হাঁটবেন, সাঁতার কাটবেন বা গাড়ি চালাবেন না — ১৫ সেমি জলই আপনাকে ভাসিয়ে নিতে পারে।',
        'জলে ডুবে থাকা বেসমেন্ট বা আন্ডারপাসে ঢুকবেন না।',
        'যাচাইহীন বার্তায় বিশ্বাস করবেন না; শেয়ারের আগে TruthGuard-যাচাই করা রিপোর্ট দেখুন।',
      ],
    },
    after: {
      en: [
        'Boil or disinfect drinking water before use.',
        'Photograph damage and submit a report in SAFENET so coordinators can route relief.',
      ],
      hi: [
        'पीने से पहले पानी उबालें या शुद्ध करें।',
        'नुकसान की फ़ोटो लेकर SAFENET में रिपोर्ट भेजें ताकि समन्वयक राहत भेज सकें।',
      ],
      ta: [
        'குடிக்கும் முன் தண்ணீரை காய்ச்சி அல்லது சுத்திகரிக்கவும்.',
        'சேதத்தை புகைப்படமாக எடுத்து SAFENET-இல் புகார் அளிக்கவும், ஒருங்கிணைப்பாளர் நிவாரணம் அனுப்புவர்.',
      ],
      bn: [
        'পানের আগে জল ফুটিয়ে বা শোধিত করে নিন।',
        'ক্ষয়ক্ষতির ছবি তুলে SAFENET-এ রিপোর্ট করুন যাতে সমন্বয়কারীরা ত্রাণ পাঠাতে পারেন।',
      ],
    },
    keywords: ['flood', 'flooding', 'बाढ़', 'बाढ', 'पानी भर', 'பெருவெள்ளம்', 'வெள்ளம்', 'বন্যা', 'জলোচ্ছ্বাস'],
  },
  fire: {
    icon: '🔥',
    title: { en: 'Fire', hi: 'आग', ta: 'தீ விபத்து', bn: 'আগুন' },
    summary: {
      en: 'Raise the alarm, get out, and stay out. Call 101 or 112.',
      hi: 'अलार्म बजाएँ, बाहर निकलें और बाहर ही रहें। 101 या 112 पर कॉल करें।',
      ta: 'அலாரம் கொடுங்கள், வெளியேறுங்கள், வெளியேயே இருங்கள். 101 அல்லது 112-ஐ அழையுங்கள்.',
      bn: 'সতর্কতা দিন, বেরিয়ে যান এবং বাইরেই থাকুন। 101 বা 112-এ ফোন করুন।',
    },
    do: {
      en: [
        'Shout "Fire!" and alert everyone in the building.',
        'Crawl low under smoke and cover your nose with a cloth.',
        'Close doors behind you to slow the spread, then leave by the nearest safe exit.',
        'Use a fire extinguisher only on a small, contained fire and only if you have a clear exit.',
      ],
      hi: [
        '"आग लगी!" चिल्लाकर इमारत में सबको सतर्क करें।',
        'धुएँ के नीचे झुककर चलें और कपड़े से नाक ढकें।',
        'पीछे दरवाज़े बंद करें और निकटतम सुरक्षित रास्ते से निकलें।',
        'छोटी, सीमित आग में ही अग्निशामक यंत्र का उपयोग करें, और तभी जब निकलने का रास्ता साफ़ हो।',
      ],
      ta: [
        '"தீ!" என்று கத்தி கட்டிடத்தில் உள்ள அனைவரையும் எச்சரிக்கவும்.',
        'புகையின் கீழே தாழ்வாக ஊர்ந்து, துணியால் மூக்கை மூடவும்.',
        'பின்னால் கதவுகளை மூடி, அருகில் உள்ள பாதுகாப்பான வழியில் வெளியேறவும்.',
        'சிறிய தீயில் மட்டும், வெளியேற வழி தெளிவாக இருந்தால் மட்டும் தீயணைப்பானைப் பயன்படுத்தவும்.',
      ],
      bn: [
        '‘আগুন!’ বলে চিৎকার করে ভবনের সবাইকে সতর্ক করুন।',
        'ধোঁয়ার নিচে হামাগুড়ি দিয়ে চলুন, কাপড় দিয়ে নাক ঢাকুন।',
        'পেছনে দরজা বন্ধ করে নিকটতম নিরাপদ পথে বেরিয়ে যান।',
        'ছোট আগুনে, আর বেরোনোর পথ স্পষ্ট থাকলেই কেবল অগ্নিনির্বাপক ব্যবহার করুন।',
      ],
    },
    dont: {
      en: [
        'Do not use the lift during a fire.',
        'Do not go back inside for belongings.',
        'Do not open a door if it feels hot or smoke is seeping in — use another exit and call 101.',
      ],
      hi: [
        'आग के समय लिफ़्ट का उपयोग न करें।',
        'सामान लेने के लिए वापस अंदर न जाएँ।',
        'दरवाज़ा गर्म लगे या धुआँ आए तो उसे न खोलें — दूसरा रास्ता लें और 101 पर कॉल करें।',
      ],
      ta: [
        'தீ விபத்தின் போது மின்தூக்கியைப் பயன்படுத்த வேண்டாம்.',
        'பொருட்களுக்காக மீண்டும் உள்ளே செல்ல வேண்டாம்.',
        'கதவு சூடாக இருந்தாலோ புகை வந்தாலோ திறக்க வேண்டாம் — வேறு வழி சென்று 101-ஐ அழையுங்கள்.',
      ],
      bn: [
        'আগুন লাগলে লিফট ব্যবহার করবেন না।',
        'জিনিসপত্রের জন্য আবার ভেতরে যাবেন না।',
        'দরজা গরম লাগলে বা ধোঁয়া এলে তা খুলবেন না — অন্য পথ নিন এবং 101-এ ফোন করুন।',
      ],
    },
    after: {
      en: [
        'Get burns cooled under clean running water for 20 minutes; seek medical help for large burns.',
        'Report the incident in SAFENET with location so nearby responders are notified.',
      ],
      hi: [
        'जले हुए हिस्से को 20 मिनट तक साफ़ बहते पानी से ठंडा करें; बड़े जलने पर डॉक्टर से मिलें।',
        'स्थान की जानकारी के साथ SAFENET में घटना दर्ज करें।',
      ],
      ta: [
        'தீக்காயங்களை 20 நிமிடங்கள் சுத்தமான ஓடும் நீரில் குளிர்விக்கவும்; பெரிய காயங்களுக்கு மருத்துவ உதவி பெறவும்.',
        'இட விவரத்துடன் SAFENET-இல் சம்பவத்தைப் பதிவு செய்யவும்.',
      ],
      bn: [
        'পোড়া স্থান ২০ মিনিট পরিষ্কার চলমান জলে ঠান্ডা করুন; বড় পোড়ায় চিকিৎসা নিন।',
        'স্থান উল্লেখ করে SAFENET-এ ঘটনা রিপোর্ট করুন।',
      ],
    },
    keywords: ['fire', 'aag', 'आग', 'आग लग', 'धुआं', 'தீ', 'புகை', 'আগুন', 'ধোঁয়া', 'burn'],
  },
  earthquake: {
    icon: '🏚️',
    title: { en: 'Earthquake', hi: 'भूकंप', ta: 'நிலநடுக்கம்', bn: 'ভূমিকম্প' },
    summary: {
      en: 'Drop, Cover, Hold on. After shaking stops, evacuate carefully and expect aftershocks.',
      hi: 'झुकें, ढकें, पकड़ें। कंपन रुकने पर सावधानी से बाहर निकलें; झटके फिर आ सकते हैं।',
      ta: 'குனிந்து, மூடி, பிடித்துக் கொள்ளுங்கள். அதிர்வு நின்றதும் கவனமாக வெளியேறுங்கள்; மறு அதிர்வுகள் வரலாம்.',
      bn: 'নিচু হন, ঢেকে নিন, ধরে থাকুন। কম্পন থামলে সাবধানে বেরিয়ে যান; আফটারশক আসতে পারে।',
    },
    do: {
      en: [
        'Drop to hands and knees, take cover under a sturdy table, hold on until shaking stops.',
        'If indoors without cover, crouch against an inside wall away from windows and shelves.',
        'If outdoors, move to an open area away from buildings, walls and power lines.',
        'After shaking, use stairs only and check for gas leaks before switching anything on.',
      ],
      hi: [
        'घुटनों-हाथों के बल झुकें, मज़बूत मेज़ के नीचे जाएँ और कंपन रुकने तक पकड़े रहें।',
        'अंदर मेज़ न हो तो खिड़कियों और अलमारियों से दूर भीतरी दीवार से सटकर बैठें।',
        'बाहर हों तो इमारतों, दीवारों और बिजली लाइनों से दूर खुले स्थान पर जाएँ।',
        'झटके रुकने पर केवल सीढ़ियों का उपयोग करें और कुछ ऑन करने से पहले गैस रिसाव जाँचें।',
      ],
      ta: [
        'கை-முழங்காலில் குனிந்து, உறுதியான மேசைக்கு அடியில் சென்று, அதிர்வு நிற்கும் வரை பிடித்துக் கொள்ளுங்கள்.',
        'உள்ளே மேசை இல்லையெனில் ஜன்னல், அலமாரிகளிலிருந்து விலகி உட்புற சுவரடியில் ஒடுங்குங்கள்.',
        'வெளியில் இருந்தால் கட்டிடங்கள், சுவர்கள், மின் கம்பிகளிலிருந்து விலகி திறந்த வெளிக்கு செல்லுங்கள்.',
        'அதிர்வு நின்றதும் படிக்கட்டுகளை மட்டும் பயன்படுத்தவும்; எதையும் இயக்கும் முன் எரிவாயு கசிவைச் சரிபார்க்கவும்.',
      ],
      bn: [
        'হাঁটু ও হাতের ভরে নিচু হয়ে মজবুত টেবিলের নিচে ঢুকুন, কম্পন থামা পর্যন্ত ধরে থাকুন।',
        'ভেতরে টেবিল না থাকলে জানালা ও তাক থেকে দূরে ভেতরের দেয়াল ঘেঁষে বসুন।',
        'বাইরে থাকলে ভবন, দেয়াল ও বিদ্যুতের তার থেকে দূরে খোলা জায়গায় যান।',
        'কম্পন থামলে কেবল সিঁড়ি ব্যবহার করুন এবং কিছু চালু করার আগে গ্যাস লিক পরীক্ষা করুন।',
      ],
    },
    dont: {
      en: [
        'Do not run outside while the ground is still shaking.',
        'Do not use lifts or stand near windows, balconies and heavy cupboards.',
        'Do not light matches or switches immediately after the quake.',
      ],
      hi: [
        'झटके चलते समय बाहर भागें नहीं।',
        'लिफ़्ट का उपयोग न करें; खिड़कियों, बालकनी और भारी अलमारियों के पास न खड़े हों।',
        'भूकंप के तुरंत बाद माचिस या स्विच न जलाएँ।',
      ],
      ta: [
        'நிலம் அதிர்ந்துகொண்டிருக்கும்போது வெளியே ஓட வேண்டாம்.',
        'மின்தூக்கி பயன்படுத்த வேண்டாம்; ஜன்னல், பால்கனி, கனமான அலமாரிகளருகில் நிற்க வேண்டாம்.',
        'நிலநடுக்கத்திற்குப் பின் உடனே தீப்பெட்டி அல்லது சுவிட்சுகளை இயக்க வேண்டாம்.',
      ],
      bn: [
        'কম্পন চলাকালীন বাইরে দৌড়াবেন না।',
        'লিফট ব্যবহার করবেন না; জানালা, বারান্দা ও ভারী আলমারির কাছে দাঁড়াবেন না।',
        'ভূমিকম্পের পরপরই দিয়াশলাই বা সুইচ জ্বালাবেন না।',
      ],
    },
    after: {
      en: [
        'Check yourself and others for injuries; help where you can without entering damaged buildings.',
        'Keep phone lines free for emergency services and follow official aftershock updates.',
      ],
      hi: [
        'अपनी और आसपास के लोगों की चोटें जाँचें; क्षतिग्रस्त इमारतों में बिना प्रवेश किए मदद करें।',
        'आपातकालीन सेवाओं के लिए फ़ोन लाइनें खाली रखें और आधिकारिक अपडेट देखें।',
      ],
      ta: [
        'உங்கள் மற்றும் மற்றவர்களின் காயங்களைச் சரிபார்க்கவும்; சேதமடைந்த கட்டிடங்களில் நுழையாமல் உதவவும்.',
        'அவசர சேவைகளுக்காக தொலைபேசி இணைப்புகளை காலியாக வைத்து அதிகாரப்பூர்வ அறிவிப்புகளைப் பின்பற்றவும்.',
      ],
      bn: [
        'নিজে ও আশপাশের মানুষের আঘাত পরীক্ষা করুন; ক্ষতিগ্রস্ত ভবনে না ঢুকে সাহায্য করুন।',
        'জরুরি সেবার জন্য ফোন লাইন খালি রাখুন এবং সরকারি আপডেট অনুসরণ করুন।',
      ],
    },
    keywords: ['earthquake', 'bhukamp', 'भूकंप', 'भूचाल', 'கம்பன்', 'நிலநடுக்கம்', 'ভূমিকম্প', 'tremor', 'quake'],
  },
  heatwave: {
    icon: '🌡️',
    title: { en: 'Heatwave', hi: 'लू / भीषण गर्मी', ta: 'வெப்ப அலை', bn: 'তাপপ্রবাহ' },
    summary: {
      en: 'Stay cool, drink water often, and check on the elderly and children.',
      hi: 'ठंडी जगह रहें, बार-बार पानी पिएँ, और बुज़ुर्गों व बच्चों का ध्यान रखें।',
      ta: 'குளிர்ச்சியாக இருங்கள், அடிக்கடி தண்ணீர் குடியுங்கள்; முதியோர், குழந்தைகளை கவனியுங்கள்.',
      bn: 'ঠান্ডা জায়গায় থাকুন, বারবার জল পান করুন, বয়স্ক ও শিশুদের খেয়াল রাখুন।',
    },
    do: {
      en: [
        'Drink water regularly even if you are not thirsty.',
        'Stay indoors during the afternoon; use a fan, damp cloth or community cooling space.',
        'Wear light, loose cotton clothes and a hat or scarf when going out.',
        'Move anyone with hot dry skin, confusion or fainting to shade, cool them with wet cloths and call 108.',
      ],
      hi: [
        'प्यास न लगे तब भी नियमित पानी पिएँ।',
        'दोपहर में घर के अंदर रहें; पंखा, गीला कपड़ा या सामुदायिक ठंडी जगह का उपयोग करें।',
        'हल्के, ढीले सूती कपड़े पहनें और बाहर निकलते समय टोपी या दुपट्टा रखें।',
        'गर्म सूखी त्वचा, भ्रम या बेहोशी होने पर व्यक्ति को छाया में ले जाएँ, गीले कपड़े से ठंडा करें और 108 पर कॉल करें।',
      ],
      ta: [
        'தாகம் இல்லாவிட்டாலும் தொடர்ந்து தண்ணீர் குடியுங்கள்.',
        'மதிய வேளையில் வீட்டுக்குள்ளேயே இருங்கள்; விசிறி, ஈரத் துணி அல்லது சமூக குளிர் இடத்தைப் பயன்படுத்தவும்.',
        'இலகுவான பருத்தி ஆடை, தொப்பி அல்லது துப்பட்டா அணிந்து வெளியே செல்லுங்கள்.',
        'சூடான வறண்ட தோல், குழப்பம் அல்லது மயக்கம் தெரிந்தால் நிழலுக்கு அழைத்துச் சென்று ஈரத் துணியால் குளிர்வித்து 108-ஐ அழையுங்கள்.',
      ],
      bn: [
        'তেষ্টা না পেলেও নিয়মিত জল পান করুন।',
        'দুপুরে ঘরের ভেতরে থাকুন; ফ্যান, ভেজা কাপড় বা কমিউনিটি ঠান্ডা জায়গা ব্যবহার করুন।',
        'হালকা ঢিলেঢালা সুতির পোশাক, টুপি বা ওড়না পরে বাইরে যান।',
        'গরম শুকনো ত্বক, বিভ্রম বা অচেতন হলে ছায়ায় নিয়ে ভেজা কাপড়ে ঠান্ডা করুন এবং 108-এ ফোন করুন।',
      ],
    },
    dont: {
      en: [
        'Do not go out in the sun between 12 pm and 4 pm unless necessary.',
        'Do not give alcohol, tea or coffee to someone affected by heat.',
        'Do not leave children, elderly people or pets inside parked vehicles.',
      ],
      hi: [
        'जरूरत न हो तो दोपहर 12 से 4 बजे तक धूप में न जाएँ।',
        'लू से प्रभावित व्यक्ति को शराब, चाय या कॉफ़ी न दें।',
        'बच्चों, बुज़ुर्गों या पालतू जानवरों को खड़ी गाड़ी में अकेला न छोड़ें।',
      ],
      ta: [
        'அவசியம் இல்லாவிட்டால் மதியம் 12 முதல் மாலை 4 வரை வெயிலில் செல்ல வேண்டாம்.',
        'வெப்பத்தால் பாதிக்கப்பட்டவருக்கு மது, தேநீர் அல்லது காபி கொடுக்க வேண்டாம்.',
        'குழந்தைகள், முதியவர்கள், செல்லப்பிராணிகளை நிறுத்தப்பட்ட வாகனத்தில் விட்டுச் செல்ல வேண்டாம்.',
      ],
      bn: [
        'প্রয়োজন ছাড়া দুপুর ১২টা থেকে বিকেল ৪টার মধ্যে রোদে যাবেন না।',
        'গরমে আক্রান্ত ব্যক্তিকে মদ, চা বা কফি দেবেন না।',
        'শিশু, বয়স্ক বা পোষ্যকে পার্ক করা গাড়িতে একা রাখবেন না।',
      ],
    },
    after: {
      en: [
        'Check on neighbours living alone and share drinking water with those who need it.',
        'List extra water and cooling supplies in Resources so coordinators can map shortages.',
      ],
      hi: [
        'अकेले रहने वाले पड़ोसियों का हाल जानें और ज़रूरतमंदों को पानी बाँटें।',
        'Resources में अतिरिक्त पानी और ठंडाई सामग्री दर्ज करें ताकि समन्वयक कमी का नक्शा बना सकें।',
      ],
      ta: [
        'தனியாக வசிப்பவர்களைக் கவனியுங்கள்; தேவைப்படுவோருடன் குடிநீரைப் பகிருங்கள்.',
        'கூடுதல் தண்ணீர், குளிர்வு பொருட்களை Resources-இல் பட்டியலிடுங்கள்.',
      ],
      bn: [
        'একা থাকা প্রতিবেশীদের খোঁজ নিন এবং প্রয়োজনে জল ভাগ করে নিন।',
        'বাড়তি জল ও ঠান্ডা রাখার সামগ্রী Resources-এ লিখুন যাতে সমন্বয়কারীরা ঘাটতি ম্যাপ করতে পারেন।',
      ],
    },
    keywords: ['heatwave', 'heat wave', 'heat', 'loo', 'लू', 'गर्मी', 'धूप', 'வெயில்', 'வெப்பம்', 'তাপপ্রবাহ', 'গরম', 'heat stroke'],
  },
  drought: {
    icon: '🏜️',
    title: { en: 'Drought / water scarcity', hi: 'सूखा / जल संकट', ta: 'வறட்சி / நீர்ப் பற்றாக்குறை', bn: 'খরা / জলের অভাব' },
    summary: {
      en: 'Use water strictly for drinking, cooking and hygiene. Report scarcity early.',
      hi: 'पानी केवल पीने, खाना बनाने और सफ़ाई के लिए बचाकर उपयोग करें। कमी की जल्द रिपोर्ट करें।',
      ta: 'தண்ணீரை குடிப்பு, சமையல், சுகாதாரத்திற்கு மட்டும் சேமித்து பயன்படுத்துங்கள். பற்றாக்குறையை முன்கூட்டியே புகார் செய்யுங்கள்.',
      bn: 'জল কেবল পানীয়, রান্না ও পরিচ্ছন্নতার জন্য বাঁচিয়ে ব্যবহার করুন। ঘাটতি দ্রুত রিপোর্ট করুন।',
    },
    do: {
      en: [
        'Store water in clean covered containers and label the date it was collected.',
        'Reuse grey water from washing vegetables or rinsing clothes for floors and plants.',
        'Report dry or failing water sources as a help request so tankers or supplies can be matched.',
        'Check that children, pregnant women and sick people get drinking water first.',
      ],
      hi: [
        'पानी साफ़ ढके बर्तनों में भरें और भरने की तारीख़ लिखें।',
        'सब्ज़ी धोने या कपड़े कुल्ला करने के पानी को फ़र्श और पौधों में दोबारा उपयोग करें।',
        'सूखे या बंद जल स्रोत की रिपोर्ट/मदद अनुरोध दर्ज करें ताकि टैंकर या आपूर्ति मिल सके।',
        'सुनिश्चित करें कि बच्चों, गर्भवती महिलाओं और बीमार लोगों को पीने का पानी पहले मिले।',
      ],
      ta: [
        'தண்ணீரை சுத்தமான மூடிய பாத்திரங்களில் சேமித்து, எடுத்த தேதியைக் குறிக்கவும்.',
        'காய்கறி கழுவிய, துணி வெளுக்கிய சாம்பல் நீரை தரை, செடிகளுக்கு மறுபயன்படுத்தவும்.',
        'வறண்ட/செயலிழந்த நீர் ஆதாரங்களை உதவி கோரிக்கையாகப் புகார் செய்யவும்.',
        'குழந்தைகள், கர்ப்பிணிகள், நோயாளிகளுக்கு குடிநீர் முதலில் கிடைப்பதை உறுதிப்படுத்தவும்.',
      ],
      bn: [
        'জল পরিষ্কার ঢাকা পাত্রে রাখুন এবং সংগ্রহের তারিখ লিখে রাখুন।',
        'সবজি ধোয়া বা কাপড় কাচা জলের পুনঃব্যবহার মেঝে ও গাছে করুন।',
        'শুকিয়ে যাওয়া বা অকেজো জল উৎসের কথা সহায়তা অনুরোধ হিসেবে জানান।',
        'নিশ্চিত করুন শিশু, গর্ভবতী ও অসুস্থরা আগে পানীয় জল পান।',
      ],
    },
    dont: {
      en: [
        'Do not open a tanker or queue while crowding — elderly and disabled people should go first.',
        'Do not drink untreated water from uncertain sources.',
        'Do not irrigate lawns or wash vehicles during a declared water crisis.',
      ],
      hi: [
        'टैंकर के सामने भीड़ न लगाएँ — बुज़ुर्गों और दिव्यांगों को पहले पानी दें।',
        'अनिश्चित स्रोतों का बिना उबाला पानी न पिएँ।',
        'घोषित जल संकट में लॉन की सिंचाई या गाड़ी धोना न करें।',
      ],
      ta: [
        'டேங்கர் வண்டியில் கூட்டம் போடாதீர்கள் — முதியோர், மாற்றுத்திறனாளிகள் முதலில்.',
        'நிச்சயமற்ற ஆதாரங்களில் உள்ள நீரை காய்ச்சாமல் குடிக்க வேண்டாம்.',
        'அறிவிக்கப்பட்ட நீர்ப் பற்றாக்குறையில் தோட்டத்திற்கு நீர் விட்டு, வாகனங்களைக் கழுவ வேண்டாம்.',
      ],
      bn: [
        'ট্যাংকারের সামনে ভিড় করবেন না — বয়স্ক ও প্রতিবন্ধীরা আগে জল নিন।',
        'অনিশ্চিত উৎসের অপরিশোধিত জল পান করবেন না।',
        'ঘোষিত জলসংকটে বাগানে জল দেওয়া বা গাড়ি ধোয়া করবেন না।',
      ],
    },
    after: {
      en: [
        'Use oral rehydration salts for children with diarrhoea and seek care if it continues.',
        'Share verified water-point status updates with the community tab.',
      ],
      hi: [
        'दस्त वाले बच्चों को ओआरएस दें और लगातार दस्त रहने पर इलाज कराएँ।',
        'सत्यापित जल-केंद्रों की जानकारी Community में साझा करें।',
      ],
      ta: [
        'வயிற்றுப்போக்கு உள்ள குழந்தைகளுக்கு ORS கொடுங்கள்; தொடர்ந்தால் மருத்துவம் பெறவும்.',
        'சரிபார்க்கப்பட்ட நீர் வழங்கும் இடங்களின் நிலையை Community-இல் பகிருங்கள்.',
      ],
      bn: [
        'ডায়রিয়ায় আক্রান্ত শিশুকে ORS দিন; চলতে থাকলে চিকিৎসা নিন।',
        'যাচাই করা জলকেন্দ্রের অবস্থা Community ট্যাবে শেয়ার করুন।',
      ],
    },
    keywords: ['drought', 'सूखा', 'पानी की कमी', 'वर्षा नहीं', 'வறட்சி', 'தண்ணீர் பற்றாக்குறை', 'খরা', 'জলের অভাব', 'water shortage'],
  },
};

const ALT_LANG = { or: 'hi', ur: 'hi', mr: 'hi', gu: 'hi', pa: 'hi', ne: 'hi', te: 'ta', kn: 'ta', ml: 'ta' };

export function normLang(lang) {
  if (!lang) return 'en';
  const l = String(lang).toLowerCase().slice(0, 2);
  if (HAZARDS.flood.title[l]) return l;
  return ALT_LANG[l] || 'en';
}

export function detectHazard(text) {
  const t = String(text || '').toLowerCase();
  for (const [key, h] of Object.entries(HAZARDS)) {
    if (h.keywords.some((k) => t.includes(k.toLowerCase()))) return key;
  }
  return null;
}

/** Pure, deterministic offline answer built from the bundled knowledge base. */
export function answerFromKb(message, language) {
  const lang = normLang(language);
  const t = String(message || '').toLowerCase();
  const hazardKey = detectHazard(t);
  const actions = [];
  if (hazardKey) {
    const h = HAZARDS[hazardKey];
    const lines = [
      `${h.icon} ${h.title[lang]}`,
      '',
      h.summary[lang],
      '',
      `Do ✅`,
      ...h.do[lang].map((s) => `• ${s}`),
      '',
      `Don't ❌`,
      ...h.dont[lang].map((s) => `• ${s}`),
      '',
      `After the event`,
      ...h.after[lang].map((s) => `• ${s}`),
      '',
      `☎ Emergency: 112 (all), 108 (ambulance), 101 (fire)`,
    ];
    actions.push('Open Safety Centre for the full guide');
    if (hazardKey === 'medical' || h.dont[lang]?.join(' ').match(/108|101/)) actions.push('Call 108 / 101 if life is at risk');
    return {
      intent: `hazard:${hazardKey}`,
      language: lang,
      reply: lines.join('\n'),
      sources: [`offline_kb:${hazardKey}`],
      actions,
    };
  }
  if (/(helpline|emergency number|ambulance|112|108|101|phone|contact|call)/.test(t)) {
    const lines = [
      '☎ Emergency helplines in India',
      ...HELPLINES.map((h) => `• ${h.number} — ${h.labels[lang]}`),
      '',
      'If you or someone nearby is in immediate danger, call 112 first.',
    ];
    return {
      intent: 'helplines',
      language: lang,
      reply: lines.join('\n'),
      sources: ['offline_kb:helplines'],
      actions: ['Call 112'],
    };
  }
  if (/(report|truthguard|verify|volunteer|help request|sos|shelter|food|water)/.test(t)) {
    return {
      intent: 'how_to_use',
      language: lang,
      reply: [
        'Here is how SAFENET can help you right now:',
        '• SOS → request food, water, shelter, medical help or supplies. Providers confirm availability and a coordinator approves before anything is promised.',
        '• Community → file an incident report. TruthGuard scores it and a coordinator verifies it.',
        '• Safety Centre → step-by-step guidance for floods, fires, earthquakes, heatwaves and droughts that works offline.',
        '• Resources → record what you have or need; coordinators see community shortages.',
        'Call 112 for immediate danger — SAFENET is a coordination tool, not a replacement for emergency services.',
      ].join('\n'),
      sources: ['offline_kb:app_guide'],
      actions: ['Open SOS', 'Open Community'],
    };
  }
  return {
    intent: 'general',
    language: lang,
    reply: [
      'I am the SAFENET assistant. I can give offline guidance for floods, fires, earthquakes, heatwaves and droughts, share emergency helplines, and help you report an incident or request help.',
      '',
      'Try: "What should I do in a flood?", "Emergency numbers", or "How do I request water?"',
      '',
      'For immediate danger call 112. In this offline mode I only use the bundled verified guidance pack.',
    ].join('\n'),
    sources: ['offline_kb:fallback'],
    actions: ['Open Safety Centre', 'Open SOS'],
  };
}

export function hazardsList(lang) {
  const l = normLang(lang);
  return Object.entries(HAZARDS).map(([key, h]) => ({
    key,
    icon: h.icon,
    title: h.title[l],
    summary: h.summary[l],
    do: h.do[l],
    dont: h.dont[l],
    after: h.after[l],
    helplines: HELPLINES.map((x) => ({ number: x.number, label: x.labels[l], tel: x.tel })),
  }));
}
