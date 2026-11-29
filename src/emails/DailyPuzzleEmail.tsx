import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
  Tailwind,
} from "@react-email/components";
import * as React from "react";

interface DailyPuzzleEmailProps {
  loginUrl?: string;
}

export const DailyPuzzleEmail = ({
  loginUrl = "https://urwallet.vercel.app/",
}: DailyPuzzleEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>A brand new Daily Quest puzzle is LIVE right now! Be first to solve it!</Preview>
      <Tailwind>
        <Body className="bg-[#FCF8F2] font-sans my-auto mx-auto pt-[40px] pb-[40px]">
          {/* Main Card */}
          <Container className="bg-white border-2 border-[#d88452] rounded-2xl mx-auto p-10 max-w-[500px] shadow-sm">
            {/* Live Pill */}
            <Section className="text-center mb-4">
              <Text className="inline-block bg-[#FEF0E7] border border-[#d88452] text-[#b84c1c] text-xs font-black uppercase tracking-[0.2em] px-4 py-1.5 rounded-full m-0">
                ⚡ Daily Quest Live Now
              </Text>
            </Section>

            <Heading className="text-[#324b4c] text-3xl font-black text-center mt-2 mb-2 p-0 tracking-tight">
              A New Puzzle Is Live!
            </Heading>

            <Text className="text-[#324b4c]/80 text-base leading-6 text-center mt-2 mb-6">
              A fresh Bible character mystery just dropped in your UR Wallet. Jump in right now, crack the clues, and race your Upper Room family to the top!
            </Text>

            {/* Speed Bonus Banner */}
            <Section className="bg-[#FCF8F2] border border-[#E8DFD5] rounded-xl p-4 text-center mb-8">
              <Text className="text-[#b84c1c] text-xs font-black uppercase tracking-[0.15em] m-0 mb-1">
                Speed Bonus Active
              </Text>
              <Text className="text-[#324b4c] text-sm font-bold m-0">
                1st: +10 Coins &nbsp;•&nbsp; 2nd: +8 Coins &nbsp;•&nbsp; Others: +5 Coins
              </Text>
            </Section>

            {/* Big CTA Button */}
            <Section className="text-center mt-2 mb-6">
              <Button
                className="bg-[#b84c1c] rounded-2xl text-white text-lg font-black no-underline text-center px-10 py-4 tracking-wide"
                href={loginUrl}
              >
                Click Here to Solve Now →
              </Button>
            </Section>

            <Text className="text-[#324b4c]/60 text-xs text-center m-0">
              Sign in and open the Daily Quest tab to submit your answer!
            </Text>

            <Hr className="border-[#E8DFD5] my-6" />

            <Text className="text-[#8898aa] text-xs leading-5 text-center m-0">
              Please do NOT reply to this email. This is an auto generated message.
            </Text>
          </Container>

          {/* Footer Bar */}
          <Container className="mx-auto w-[500px] bg-[#324b4c] rounded-b-xl p-8 text-center mt-0 shadow-md border-t-4 border-[#d88452]">
            <Text className="text-[#FCF8F2] text-xl font-black m-0 tracking-[0.15em] uppercase">
              The Upper Room
            </Text>
            <Text className="text-[#d88452] text-[10px] font-bold uppercase tracking-[0.3em] mt-2 mb-0">
              Community Wallet
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

export default DailyPuzzleEmail;
