import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { Section } from '@astryxdesign/core/Section'
import { Skeleton } from '@astryxdesign/core/Skeleton'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'

export function AppShellSkeleton() {
  return (
    <Stack as="main" minHeight="100dvh" width="100%" padding={6} gap={6}>
      <HStack gap={6} width="100%" vAlign="start">
        <VStack gap={3} width={220} className="hidden md:flex shrink-0">
          <Skeleton width={128} height={26} radius={2} index={0} />
          <Divider />
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} width="100%" height={34} radius={2} index={i + 1} />
          ))}
        </VStack>
        <VStack gap={6} width="100%" className="flex-1 min-w-0">
          <VStack gap={2}>
            <Skeleton width={260} height={32} radius={2} index={0} />
            <Skeleton width={380} height={18} radius={2} index={1} />
          </VStack>
          <CardGridSkeleton count={3} />
        </VStack>
      </HStack>
    </Stack>
  )
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <Grid columns={{ minWidth: 280, max: 3 }} gap={4}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} padding={5}>
          <VStack gap={3}>
            <HStack gap={3} hAlign="between" vAlign="center">
              <Skeleton width="62%" height={20} radius={2} index={i} />
              <Skeleton width={64} height={22} radius="rounded" index={i} />
            </HStack>
            <Skeleton width="100%" height={14} radius={1} index={i + 1} />
            <Skeleton width="84%" height={14} radius={1} index={i + 1} />
            <HStack gap={2}>
              <Skeleton width={64} height={24} radius={2} index={i + 2} />
              <Skeleton width={76} height={24} radius={2} index={i + 2} />
              <Skeleton width={56} height={24} radius={2} index={i + 2} />
            </HStack>
            <Divider />
            <HStack gap={2} hAlign="between">
              <Skeleton width={90} height={14} radius={1} index={i + 3} />
              <Skeleton width={110} height={14} radius={1} index={i + 3} />
            </HStack>
          </VStack>
        </Card>
      ))}
    </Grid>
  )
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <HStack gap={4} hAlign="between">
          <Skeleton width="22%" height={16} radius={1} index={0} />
          <Skeleton width="24%" height={16} radius={1} index={0} />
          <Skeleton width="18%" height={16} radius={1} index={0} />
          <Skeleton width="16%" height={16} radius={1} index={0} />
        </HStack>
        <Divider />
        {Array.from({ length: rows }).map((_, i) => (
          <VStack key={i} gap={3}>
            <HStack gap={4} hAlign="between" vAlign="center">
              <VStack gap={1} width="100%" className="flex-1 min-w-0">
                <Skeleton width="42%" height={16} radius={1} index={i} />
                <Skeleton width="28%" height={12} radius={1} index={i} />
              </VStack>
              <Skeleton width={80} height={22} radius="rounded" index={i + 1} />
              <Skeleton width={96} height={32} radius={2} index={i + 1} />
            </HStack>
            {i < rows - 1 && <Divider />}
          </VStack>
        ))}
      </VStack>
    </Card>
  )
}

export function DetailPageSkeleton() {
  return (
    <Section maxWidth={960} variant="transparent" padding={0}>
      <VStack gap={6}>
        <HStack gap={4} vAlign="center">
          <Skeleton width={56} height={56} radius="rounded" index={0} />
          <VStack gap={2} width="100%" className="flex-1 min-w-0">
            <Skeleton width={240} height={28} radius={2} index={0} />
            <Skeleton width={160} height={16} radius={1} index={1} />
          </VStack>
        </HStack>
        <Card padding={5}>
          <VStack gap={3}>
            <Skeleton width={140} height={20} radius={2} index={1} />
            <Skeleton width="100%" height={16} radius={1} index={2} />
            <Skeleton width="92%" height={16} radius={1} index={2} />
            <Skeleton width="76%" height={16} radius={1} index={3} />
          </VStack>
        </Card>
        <Card padding={5}>
          <VStack gap={3}>
            <Skeleton width={160} height={20} radius={2} index={2} />
            <HStack gap={2}>
              <Skeleton width={80} height={26} radius={2} index={3} />
              <Skeleton width={96} height={26} radius={2} index={3} />
              <Skeleton width={72} height={26} radius={2} index={4} />
            </HStack>
          </VStack>
        </Card>
      </VStack>
    </Section>
  )
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Card padding={4}>
      <VStack gap={3}>
        {Array.from({ length: rows }).map((_, i) => (
          <VStack key={i} gap={3}>
            <HStack gap={4} hAlign="between" vAlign="center">
              <VStack gap={1.5} width="100%" className="flex-1 min-w-0">
                <Skeleton width="58%" height={18} radius={1} index={i} />
                <Skeleton width="34%" height={13} radius={1} index={i} />
              </VStack>
              <Skeleton width={88} height={30} radius={2} index={i + 1} />
            </HStack>
            {i < rows - 1 && <Divider />}
          </VStack>
        ))}
      </VStack>
    </Card>
  )
}
