import UVManager from '@/viewer/uv_manager'
import 'leaflet/dist/leaflet.css'
const UVManagerInstance = new UVManager()
window.uv_instance = UVManagerInstance
UVManagerInstance.initialize()
