# Class modeling configuration options for the Universal Viewer
class ViewerConfiguration < ActiveSupport::HashWithIndifferentAccess
  # Provides the default values for the viewer
  # @return [Hash]
  def self.default_values
    {
      "modules" =>
      {
        "pagingHeaderPanel" =>
        {
          "options" =>
          {
            "autoCompleteBoxEnabled" => false,
            "imageSelectionBoxEnabled" => true
          }
        },
        "contentLeftPanel" =>
        {
          "options" =>
          {
            "branchNodesSelectable" => true,
            "defaultToTreeEnabled" => true
          }
        },
        "footerPanel" =>
        {
          "options" =>
          {
            "shareEnabled" => true
          }
        },
        "openSeadragonCenterPanel" =>
        {
          "options" =>
          {
            "immediateRender" => true,
            "maxZoomPixelRatio" => 1.0
          }
        }
      }
    }
  end

  # Constructor
  # @param values [Hash] configuration options for the Universal Viewer
  # @see https://github.com/UniversalViewer/universalviewer/blob/dev/manual/CONFIG.md
  def initialize(values = {})
    build_values = self.class.default_values.deep_merge(values.with_indifferent_access)

    super(build_values)
  end

  # Disables sharing.
  def disable_share!
    set_footer_option("shareEnabled", false)
  end

  # Disables downloads.
  def disable_downloads!
    set_footer_option("downloadEnabled", false)
  end

  private

    def set_footer_option(option, value)
      footer_panels.each do |panel|
        deep_merge!("modules" => { panel => { "options" => { option => value } } })
      end
    end

    def footer_panels
      # UV4 renders muliple footers with their own options
      ["footerPanel", "searchFooterPanel", "mobileFooterPanel"]
    end
end
