import { Hero } from "@/components/landing/hero";
import { WhyTravel } from "@/components/landing/why-travel";
import { Journeys } from "@/components/landing/journeys";
import { MedicalTourismSection } from "@/components/landing/medical-tourism-section";
import { EventFestival } from "@/components/landing/event-festival";
import { Gallery } from "@/components/landing/gallery";
import { AboutUs } from "@/components/landing/about-us";
import  BoardOfDirectors from "@/components/landing/board-of-directors";
import { SriLankaClimateLive } from "@/components/landing/sri-lanka-info";
import { TravelerTestimonials } from "@/components/landing/traveler-testimonials";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <div className="flex min-h-full flex-col bg-black text-white">
      <main className="flex-1">
        <Hero />
        <WhyTravel />
        <Journeys />
        <MedicalTourismSection />
        <EventFestival />
        <Gallery />
        <TravelerTestimonials />
        <AboutUs />
        <BoardOfDirectors/>
        <SriLankaClimateLive />
      </main>
    </div>
  );
}

