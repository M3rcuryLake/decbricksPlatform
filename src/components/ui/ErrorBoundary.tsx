import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <Stack as="main" minHeight="100dvh" hAlign="center" vAlign="center" padding={6}>
        <Card padding={6} width="100%" maxWidth={460}>
          <VStack gap={4}>
            <Heading level={1}>Something went wrong</Heading>
            <Text color="secondary">
              An unexpected error occurred while rendering this page. Reload to try again.
            </Text>
            <HStack gap={2}>
              <Button
                label="Reload page"
                variant="primary"
                onClick={() => window.location.reload()}
              />
              <Button
                label="Go home"
                variant="secondary"
                onClick={() => {
                  this.setState({ hasError: false })
                  window.location.assign('/')
                }}
              />
            </HStack>
          </VStack>
        </Card>
      </Stack>
    )
  }
}
