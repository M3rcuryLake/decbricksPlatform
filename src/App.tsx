import { Heading } from '@astryxdesign/core/Heading'
import { Stack, VStack } from '@astryxdesign/core/Stack'
import { PageTransition } from '@/components/layout/PageTransition.tsx'
import { BrandMark } from '@/components/ui/BrandMark.tsx'

export default function App() {
  return (
    <Stack
      as="main"
      minHeight="100dvh"
      hAlign="center"
      vAlign="center"
      paddingInline={5}
      paddingBlock={8}
      className="auth-canvas"
    >
      <PageTransition>
        <VStack gap={6} hAlign="center">
          <BrandMark />
          <Heading
            level={1}
            type="display-1"
            justify="center"
            textWrap="balance"
            className="text-5xl sm:text-7xl md:text-8xl tracking-tight"
          >
            Coming soon
          </Heading>
        </VStack>
      </PageTransition>
    </Stack>
  )
}
