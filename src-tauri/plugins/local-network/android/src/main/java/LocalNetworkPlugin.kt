package org.webosbrew.devman.localnetwork

import android.app.Activity
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.RouteInfo
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.net.InetAddress

@InvokeArg
class FindNetworkArgs {
    /** A numeric IP address. */
    lateinit var address: String
}

@InvokeArg
class DocumentArgs {
    lateinit var uri: String
}

@TauriPlugin
class LocalNetworkPlugin(private val host: Activity) : Plugin(host) {
    override fun load(webView: android.webkit.WebView) {
        val permission = "android.permission.ACCESS_LOCAL_NETWORK"
        if (android.os.Build.VERSION.SDK_INT >= 37 &&
            host.checkSelfPermission(permission) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            host.runOnUiThread { host.requestPermissions(arrayOf(permission), 371) }
        }
    }

    // A Storage Access Framework URI can end in an opaque database ID.
    @Command
    fun documentName(invoke: Invoke) {
        try {
            val uri = android.net.Uri.parse(invoke.parseArgs(DocumentArgs::class.java).uri)
            require(uri.scheme == "content")
            val column = android.provider.OpenableColumns.DISPLAY_NAME
            val name = host.contentResolver.query(uri, arrayOf(column), null, null, null)?.use {
                if (it.moveToFirst()) it.getString(it.getColumnIndexOrThrow(column)) else null
            }
            require(!name.isNullOrBlank()) { "The selected file has no display name" }
            invoke.resolve(JSObject().apply { put("name", name) })
        } catch (ex: Exception) {
            invoke.reject(ex.message)
        }
    }

    private val connectivity = host.getSystemService(ConnectivityManager::class.java)

    /**
     * Find the network to bind a socket for an address to.
     *
     * Resolves `handle` to the [Network.getNetworkHandle] of the network with
     * the most specific route to the address, as a string. Default routes do
     * not count. Resolves no `handle` when no network has such a route, or when
     * the active network is a VPN that routes the address. The socket then
     * follows the default network.
     */
    @Command
    fun findNetwork(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(FindNetworkArgs::class.java)
            // A numeric address parses without a DNS lookup.
            val network = findNetwork(InetAddress.getByName(args.address))
            val result = JSObject()
            if (network != null) {
                result.put("handle", network.networkHandle.toString())
            }
            invoke.resolve(result)
        } catch (ex: Exception) {
            invoke.reject(ex.message)
        }
    }

    private fun findNetwork(target: InetAddress): Network? {
        val active = connectivity.activeNetwork
        if (active != null && isVpn(active) && localRoute(active, target) != null) {
            return null
        }
        @Suppress("DEPRECATION")
        return connectivity.allNetworks
            .filterNot(::isVpn)
            .mapNotNull { network -> localRoute(network, target)?.let { network to it } }
            // On a tie, prefer a network that is not mobile data.
            .maxWithOrNull(compareBy({ it.second.destination.prefixLength }, { !isCellular(it.first) }))
            ?.first
    }

    private fun localRoute(network: Network, target: InetAddress): RouteInfo? =
        connectivity.getLinkProperties(network)?.routes
            ?.filter { !it.isDefaultRoute && it.matches(target) }
            ?.maxByOrNull { it.destination.prefixLength }

    private fun isVpn(network: Network) = hasTransport(network, NetworkCapabilities.TRANSPORT_VPN)

    private fun isCellular(network: Network) =
        hasTransport(network, NetworkCapabilities.TRANSPORT_CELLULAR)

    private fun hasTransport(network: Network, transport: Int) =
        connectivity.getNetworkCapabilities(network)?.hasTransport(transport) == true
}
