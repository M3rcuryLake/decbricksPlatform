import { BrowserRouter, Route, Routes } from 'react-router'
import Home from './routes/Home.tsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </BrowserRouter>
  )
}
