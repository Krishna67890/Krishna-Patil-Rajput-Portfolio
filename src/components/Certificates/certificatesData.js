// Shared Portfolio Certificates Data & Assets (used by both Portfolio Certificates page and KaliOS Certificates App)

import cppCert from '../../assets/Certificates/Cpp-and-Oop-Concepts.jpg';
import pythonCert from '../../assets/Certificates/Python Complete course.jpg';
import spotifyCert from '../../assets/Certificates/Spotify data Visualization.jpg';
import hacktoberfestCert from '../../assets/Certificates/Certificate of Hacktoberfest.jpg';
import cyberCert from '../../assets/Certificates/Cybersecurity essentials 101.jpg';
import careerCert from '../../assets/Certificates/All India Carear Summit Aptus.jpg';
import mernCert from '../../assets/Certificates/Mern Stack Interview quetions.jpg';
import cloudCert from '../../assets/Certificates/Cloud Native Bhujbal knowlege city.jpg';
import jsDomCert from '../../assets/Certificates/JS Dom Manupulation from fyned aademy.jpg';
import internshipCert from '../../assets/Certificates/Full stack dev internship program by eduraka.jpg';
import aiHackCert from '../../assets/Certificates/International Agentic AI Hacathon Sandip University.jpg';
import copadoCert from '../../assets/Certificates/copodo-certified-capadoai-certificate.jpg';

// PDF Certificates (for portfolio download link)
import finlitCert from '../../assets/Certificates/Innovate4FinLit By Hack2skill Game Challenge.pdf';
import prototypeCert from '../../assets/Certificates/Prototype Submission solution Challenge 2026 - Build with AI.pdf';
import spaceHackCert from '../../assets/Certificates/Bhartiya Antariksh Hacathon 2026.pdf';
import amdHackCert from '../../assets/Certificates/AMD Developer Hackathon_ ACT II-certificate.pdf';
import promptWars1Cert from '../../assets/Certificates/PromptWars Virtual Challenge 1.pdf';
import promptWars2Cert from '../../assets/Certificates/PromptWars Virtual Challenge 2.pdf';
import promptWars3Cert from '../../assets/Certificates/Promptwars Virtual Challenge 3.pdf';
import promptWars4Cert from '../../assets/Certificates/Promptwars Virtual Challenge 4.pdf';
import genAiAcademy2Pdf from '../../assets/Certificates/GenAIAcademyAPAC2026-Cohert-2-Hacathon-H2S.pdf';
import genAiMastermindPdf from '../../assets/Certificates/Generative AI Mastermind Certificate.pdf';
import googleCloudGenAi3Pdf from '../../assets/Certificates/Google Cloud Gen AI Academy APAC Edition Cohort 3.pdf';

// PNG / JPG / GIF Previews
import finlitImg from '../../assets/Certificates/Innovate4FinLit-Game-Challenge.png';
import prototypeImg from '../../assets/Certificates/Solution Challenge 2026 Build with AI.png';
import spaceHackImg from '../../assets/Certificates/Bhartiya Antariksh Hacathon 2026.png';
import amdHackImg from '../../assets/Certificates/AMD Developer Hackathon_ ACT II-certificate.png';
import promptWars1Img from '../../assets/Certificates/PromptWars Virtual Challenge 1.png';
import promptWars2Img from '../../assets/Certificates/PromptWars Virtual Challenge 2.png';
import promptWars3Img from '../../assets/Certificates/PromptWars Virtual Challenge 3.png';
import promptWars4Img from '../../assets/Certificates/PromptWars Virtual Challenge 4.png';
import genAiAcademy2Img from '../../assets/Certificates/GenAIAcademyAPAC2026-Cohert-2-Hacathon-H2S.png';
import genAiMastermindImg from '../../assets/Certificates/Generative AI Mastermind Certificate.png';
import googleCloudGenAi3Img from '../../assets/Certificates/Google Cloud Gen AI Academy APAC Edition Cohort 3.png';
import viksitBharatImg from '../../assets/Certificates/Viksit-Bharat-Young-Leaders-Dialogue-2027-Affairs-and-Sports.png';

import ibmDatathonPdf from '../../assets/Certificates/Emailing IBM Datathon 2026 Participation Certificate Krishna Ajaysing Patil.pdf';
import honeywellCyberPdf from '../../assets/Certificates/Honeywell Technologies Future Skills Edge Program On Cybersecurity with Bharatcares From nov2026 to dec2026.pdf';
import ethicalHackingPdf from '../../assets/Certificates/Krishna Ethical Hacking Career Certificate .pdf';

import ibmDatathonImg from '../../assets/Certificates/Emailing IBM Datathon 2026 Participation Certificate.jpg';
import honeywellCyberImg from '../../assets/Certificates/Honeywell Technologies Future Skills Edge Program On Cybersecurity with Bharatcares From nov2026 to dec2026.png';
import ethicalHackingImg from '../../assets/Certificates/Krishna Ethical Hacking Career Certificate .png';
import multicloudEngImg from '../../assets/Certificates/Krishna Patil Multicloud Engineering Deboistech Certificate.png';
import deboistechAiImg from '../../assets/Certificates/Krishna Patil deboistech AI Forward deployed engineering Pre wintern tech series.png';
import replitCertImg from '../../assets/Certificates/replit-certification-level-1.gif';

const certificatesData = [
  {
    title: "IBM Datathon 2026 Participation",
    issuer: "IBM",
    file: ibmDatathonPdf,
    image: ibmDatathonImg,
    type: "pdf",
    description: "Participation certificate for IBM Datathon 2026.",
    narration: "IBM Datathon 2026 Participation Certificate."
  },
  {
    title: "Future Skills Edge Cybersecurity Program",
    issuer: "Honeywell / Bharatcares",
    file: honeywellCyberPdf,
    image: honeywellCyberImg,
    type: "pdf",
    description: "Successfully completed Honeywell Technologies Future Skills Edge Program on Cybersecurity with Bharatcares.",
    narration: "Honeywell Technologies Future Skills Edge Program on Cybersecurity Certificate."
  },
  {
    title: "Ethical Hacking Career Certificate",
    issuer: "Professional Certification",
    file: ethicalHackingPdf,
    image: ethicalHackingImg,
    type: "pdf",
    description: "Comprehensive career certification in Ethical Hacking and cybersecurity defenses.",
    narration: "Ethical Hacking Career Certificate."
  },
  {
    title: "Multicloud Engineering",
    issuer: "Deboistech",
    image: multicloudEngImg,
    description: "Certification in Multicloud Engineering and cloud architecture from Deboistech.",
    narration: "Multicloud Engineering Deboistech Certificate."
  },
  {
    title: "AI Forward Deployed Engineering",
    issuer: "Deboistech / Pre Wintern Tech Series",
    image: deboistechAiImg,
    description: "Completed AI Forward Deployed Engineering training during the Pre-Wintern Tech Series.",
    narration: "AI Forward Deployed Engineering Deboistech Certificate."
  },
  {
    title: "Replit Certification Level 1",
    issuer: "Replit",
    image: replitCertImg,
    description: "Achieved Level 1 Certification in coding and development proficiency from Replit.",
    narration: "Replit Certification Level 1."
  },
  {
    title: "Google Cloud Gen AI Academy - Cohort 3",
    issuer: "Google Cloud / APAC Edition",
    file: googleCloudGenAi3Pdf,
    image: googleCloudGenAi3Img,
    type: "pdf",
    description: "Successfully completed Google Cloud Gen AI Academy APAC Edition Cohort 3.",
    narration: "Google Cloud Gen AI Academy APAC Edition Cohort 3 Certificate."
  },
  {
    title: "Gen AI Academy APAC 2026 - Cohort 2 Hackathon",
    issuer: "Google Cloud Gen AI",
    file: genAiAcademy2Pdf,
    image: genAiAcademy2Img,
    type: "pdf",
    description: "Certificate of achievement for participation and innovation in Gen AI Academy APAC Cohort 2 Hackathon.",
    narration: "Gen AI Academy APAC 2026 Cohort 2 Hackathon Certificate."
  },
  {
    title: "Generative AI Mastermind",
    issuer: "Mastermind Certification",
    file: genAiMastermindPdf,
    image: genAiMastermindImg,
    type: "pdf",
    description: "Completed Generative AI Mastermind professional training and certification.",
    narration: "Generative AI Mastermind Certificate."
  },
  {
    title: "Viksit Bharat Young Leaders Dialogue 2027",
    issuer: "Affairs and Sports",
    image: viksitBharatImg,
    description: "Recognition for participation in Viksit Bharat Young Leaders Dialogue 2027 (Affairs and Sports).",
    narration: "Viksit Bharat Young Leaders Dialogue 2027 Certificate for Affairs and Sports."
  },
  {
    title: "Google Build with AI Prototype",
    issuer: "Google Solution Challenge 2026",
    file: prototypeCert,
    image: prototypeImg,
    type: "pdf",
    description: "Official recognition for building an AI prototype for the Google Solution Challenge 2026.",
    narration: "Google Build with AI Prototype Certificate. This recognizes the successful submission of an AI-powered solution for the Google Solution Challenge 2026."
  },
  {
    title: "AMD Developer Hackathon ACT II",
    issuer: "AMD / Hack2skill",
    file: amdHackCert,
    image: amdHackImg,
    type: "pdf",
    description: "Certificate of achievement in the AMD Developer Hackathon ACT II for high-performance computing.",
    narration: "AMD Developer Hackathon ACT 2 Certificate. Recognized for high-performance computing solutions."
  },
  {
    title: "Bhartiya Antariksh Hackathon 2026",
    issuer: "ISRO / Government of India",
    file: spaceHackCert,
    image: spaceHackImg,
    type: "pdf",
    description: "Official recognition for participation in the Bhartiya Antariksh Hackathon 2026, focused on space technology.",
    narration: "Bhartiya Antariksh Hackathon 2026 Certificate. Honored for space-tech innovation."
  },
  {
    title: "PromptWars Challenge 1",
    issuer: "Google Developer Groups",
    file: promptWars1Cert,
    image: promptWars1Img,
    type: "pdf",
    description: "Awarded for excellence in Prompt Engineering during PromptWars Challenge 1.",
    narration: "Prompt Wars Virtual Challenge 1 Certificate. Demonstrating expertise in generative AI prompt engineering."
  },
  {
    title: "PromptWars Challenge 2",
    issuer: "Google Developer Groups",
    file: promptWars2Cert,
    image: promptWars2Img,
    type: "pdf",
    description: "Awarded for excellence in Prompt Engineering during PromptWars Challenge 2.",
    narration: "Prompt Wars Virtual Challenge 2 Certificate."
  },
  {
    title: "PromptWars Challenge 3",
    issuer: "Google Developer Groups",
    file: promptWars3Cert,
    image: promptWars3Img,
    type: "pdf",
    description: "Awarded for excellence in Prompt Engineering during PromptWars Challenge 3.",
    narration: "Prompt Wars Virtual Challenge 3 Certificate."
  },
  {
    title: "PromptWars Challenge 4",
    issuer: "Google Developer Groups",
    file: promptWars4Cert,
    image: promptWars4Img,
    type: "pdf",
    description: "Awarded for excellence in Prompt Engineering during PromptWars Challenge 4.",
    narration: "Prompt Wars Virtual Challenge 4 Certificate."
  },
  {
    title: "Innovate4FinLit Winner",
    issuer: "Hack2skill Game Challenge",
    file: finlitCert,
    image: finlitImg,
    type: "pdf",
    description: "Awarded for winning the Innovate for Financial Literacy Hackathon Game Challenge.",
    narration: "Innovate 4 FinLit Winner Certificate. Awarded by Hack 2 Skill for excellence in developing financial literacy gaming solutions."
  },
  {
    title: "Copado AI Certified",
    issuer: "Copado",
    image: copadoCert,
    description: "Certified expert in Copado AI for DevOps and automation workflows.",
    narration: "Copado AI Certified Developer. Demonstrating expertise in AI-driven DevOps and automation."
  },
  {
    title: "International Agentic AI Hackathon",
    issuer: "Sandip University",
    image: aiHackCert,
    description: "Recognized for participation and innovation in the International Agentic AI Hackathon.",
    narration: "International Agentic AI Hackathon Certificate from Sandip University.",
    initialRotation: 270,
    initialScale: 0.7
  },
  {
    title: "C++ and OOP Concepts",
    issuer: "Course Completion",
    image: cppCert,
    description: "Comprehensive certification in C++ programming and Object Oriented Programming principles.",
    narration: "Certificate for C++ and OOP Concepts.",
    initialRotation: 270,
    initialScale: 0.7
  },
  {
    title: "Python Complete Course",
    issuer: "Course Completion",
    image: pythonCert,
    description: "Mastery of Python programming language from basics to advanced levels.",
    narration: "Python Complete Course Certificate."
  },
  {
    title: "Full Stack Web Development Internship",
    issuer: "Edureka",
    image: internshipCert,
    description: "Successfully completed the Full Stack Web Development internship program.",
    narration: "Full Stack Web Development Internship Certificate by Edureka."
  },
  {
    title: "Cybersecurity Essentials 101",
    issuer: "Cisco / Networking Academy",
    image: cyberCert,
    description: "Foundational knowledge in cybersecurity threats, risks, and protection methods.",
    narration: "Cybersecurity Essentials 101 Certificate."
  },
  {
    title: "Cloud Native Computing",
    issuer: "Bhujbal Knowledge City",
    image: cloudCert,
    description: "Certification in Cloud Native technologies and architectures.",
    narration: "Cloud Native Computing Certificate from Bhujbal Knowledge City."
  },
  {
    title: "JS DOM Manipulation",
    issuer: "Fyned Academy",
    image: jsDomCert,
    description: "Expertise in JavaScript Document Object Model manipulation for dynamic web apps.",
    narration: "JavaScript DOM Manipulation Certificate from Fyned Academy."
  },
  {
    title: "Hacktoberfest Contribution",
    issuer: "DigitalOcean / Hacktoberfest",
    image: hacktoberfestCert,
    description: "Awarded for successful contributions to open-source projects during Hacktoberfest.",
    narration: "Certificate of Hacktoberfest."
  },
  {
    title: "Spotify Data Visualization",
    issuer: "Data Science Project",
    image: spotifyCert,
    description: "Certification for data analysis and visualization of Spotify streaming data.",
    narration: "Spotify Data Visualization Certificate."
  },
  {
    title: "MERN Stack Interview Prep",
    issuer: "Technical Training",
    image: mernCert,
    description: "Advanced preparation and mastery of MERN stack concepts for professional roles.",
    narration: "MERN Stack Interview Questions Certificate."
  },
  {
    title: "All India Career Summit",
    issuer: "Aptus",
    image: careerCert,
    description: "Participation in the national level career summit for engineering professionals.",
    narration: "All India Career Summit Certificate by Aptus."
  }
];

export default certificatesData;
